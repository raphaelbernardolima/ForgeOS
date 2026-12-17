//! ForgeOS Native — `wgpu` ArchViz Renderer (DirectX 12 / Vulkan / Metal).
//! Features:
//! - Hardware `Depth32Float` + 4x MSAA
//! - Real-Time 2048x2048 Directional Sun Shadow Map + 9-Tap PCF Soft Shadows
//! - Fullscreen Physical Atmospheric Sky Pass
//! - World-Space Triplanar Procedural PBR Materials + Crisp Architectural Edges
//! - Tessellation for Oriented Boxes, Smooth Cylinders, Gable Roofs, and Imported `.GLB` Meshes

use bytemuck::{Pod, Zeroable};
use forge_kernel::{CadScene, CadSolid, ShapeKind, SolidId};
use forge_math::{build_sun_view_proj, FaceAxis, OrbitalCamera, MM_TO_M};
use glam::{Mat3, Vec3};

pub const SHADOW_MAP_SIZE: u32 = 2048;

#[repr(C)]
#[derive(Clone, Copy, Pod, Zeroable)]
pub struct SceneUniform {
    pub view_proj: [[f32; 4]; 4],
    pub inv_view_proj: [[f32; 4]; 4],
    pub sun_view_proj: [[f32; 4]; 4],
    pub eye_pos: [f32; 4],
    pub sun_dir: [f32; 4],
    pub sky_zenith: [f32; 4],
    pub sky_horizon: [f32; 4],
}

#[repr(C)]
#[derive(Clone, Copy, Pod, Zeroable)]
pub struct CadVertex {
    pub position: [f32; 3],
    pub normal: [f32; 3],
    pub color: [f32; 4],
    /// `[roughness, metallic, selection_state (0=none, 1=selected, 2=hovered_face), material_shader_id]`
    pub pbr: [f32; 4],
}

impl CadVertex {
    pub const LAYOUT: wgpu::VertexBufferLayout<'static> = wgpu::VertexBufferLayout {
        array_stride: std::mem::size_of::<CadVertex>() as wgpu::BufferAddress,
        step_mode: wgpu::VertexStepMode::Vertex,
        attributes: &[
            wgpu::VertexAttribute {
                offset: 0,
                shader_location: 0,
                format: wgpu::VertexFormat::Float32x3,
            },
            wgpu::VertexAttribute {
                offset: 12,
                shader_location: 1,
                format: wgpu::VertexFormat::Float32x3,
            },
            wgpu::VertexAttribute {
                offset: 24,
                shader_location: 2,
                format: wgpu::VertexFormat::Float32x4,
            },
            wgpu::VertexAttribute {
                offset: 40,
                shader_location: 3,
                format: wgpu::VertexFormat::Float32x4,
            },
        ],
    };
}

pub struct TessellatedScene {
    pub opaque: Vec<CadVertex>,
    pub transparent: Vec<CadVertex>,
    pub edges: Vec<CadVertex>,
}

/// Tessellates every solid in `CadScene` (plus an optional live interactive ghost solid).
pub fn build_scene_geometry(
    scene: &CadScene,
    eye_m: Vec3,
    hovered_face: Option<(SolidId, FaceAxis)>,
    ghost: Option<&CadSolid>,
) -> TessellatedScene {
    let mut opaque = Vec::with_capacity(scene.solids.len() * 36);
    let mut transparent_items: Vec<(f32, Vec<CadVertex>)> = Vec::new();
    let mut edges = Vec::with_capacity(scene.solids.len() * 24);

    for (id, solid) in &scene.solids {
        let is_selected = scene.selected == Some(id);
        let hovered_for_solid = hovered_face.and_then(|(hid, f)| if hid == id { Some(f) } else { None });
        if solid.color[3] < 0.98 {
            let mut tmp = Vec::with_capacity(36);
            tessellate_solid(solid, is_selected, hovered_for_solid, &mut tmp, &mut edges);
            let dist_sq = (solid.center_mm * MM_TO_M).distance_squared(eye_m);
            transparent_items.push((dist_sq, tmp));
        } else {
            tessellate_solid(solid, is_selected, hovered_for_solid, &mut opaque, &mut edges);
        }
    }

    if let Some(g) = ghost {
        let mut tmp = Vec::with_capacity(36);
        tessellate_solid(g, true, None, &mut tmp, &mut edges);
        transparent_items.push((0.0, tmp));
    }

    // Back-to-front sort for transparent glass/water/ghost solids
    transparent_items.sort_by(|a, b| b.0.partial_cmp(&a.0).unwrap_or(std::cmp::Ordering::Equal));
    let mut transparent = Vec::new();
    for (_, mut verts) in transparent_items {
        transparent.append(&mut verts);
    }

    TessellatedScene {
        opaque,
        transparent,
        edges,
    }
}

fn tessellate_solid(
    solid: &CadSolid,
    is_selected: bool,
    hovered_face: Option<FaceAxis>,
    out_tris: &mut Vec<CadVertex>,
    out_edges: &mut Vec<CadVertex>,
) {
    let center = solid.center_mm * MM_TO_M;
    let half = solid.size_mm * (MM_TO_M * 0.5);
    let rot = Mat3::from_rotation_y(solid.yaw_rad);
    let mat_id = solid.material.shader_id();
    let edge_col = if is_selected {
        [0.06, 0.45, 0.46, 0.95]
    } else {
        [0.14, 0.18, 0.22, 0.26]
    };

    match &solid.shape {
        ShapeKind::Box => {
            let faces: [(FaceAxis, Vec3, [Vec3; 4]); 6] = [
                (
                    FaceAxis::PosZ,
                    Vec3::Z,
                    [
                        Vec3::new(-half.x, -half.y, half.z),
                        Vec3::new(half.x, -half.y, half.z),
                        Vec3::new(half.x, half.y, half.z),
                        Vec3::new(-half.x, half.y, half.z),
                    ],
                ),
                (
                    FaceAxis::NegZ,
                    Vec3::NEG_Z,
                    [
                        Vec3::new(half.x, -half.y, -half.z),
                        Vec3::new(-half.x, -half.y, -half.z),
                        Vec3::new(-half.x, half.y, -half.z),
                        Vec3::new(half.x, half.y, -half.z),
                    ],
                ),
                (
                    FaceAxis::PosX,
                    Vec3::X,
                    [
                        Vec3::new(half.x, -half.y, half.z),
                        Vec3::new(half.x, -half.y, -half.z),
                        Vec3::new(half.x, half.y, -half.z),
                        Vec3::new(half.x, half.y, half.z),
                    ],
                ),
                (
                    FaceAxis::NegX,
                    Vec3::NEG_X,
                    [
                        Vec3::new(-half.x, -half.y, -half.z),
                        Vec3::new(-half.x, -half.y, half.z),
                        Vec3::new(-half.x, half.y, half.z),
                        Vec3::new(-half.x, half.y, -half.z),
                    ],
                ),
                (
                    FaceAxis::PosY,
                    Vec3::Y,
                    [
                        Vec3::new(-half.x, half.y, half.z),
                        Vec3::new(half.x, half.y, half.z),
                        Vec3::new(half.x, half.y, -half.z),
                        Vec3::new(-half.x, half.y, -half.z),
                    ],
                ),
                (
                    FaceAxis::NegY,
                    Vec3::NEG_Y,
                    [
                        Vec3::new(-half.x, -half.y, -half.z),
                        Vec3::new(half.x, -half.y, -half.z),
                        Vec3::new(half.x, -half.y, half.z),
                        Vec3::new(-half.x, -half.y, half.z),
                    ],
                ),
            ];

            for (axis, local_n, q) in faces {
                let state = if hovered_face == Some(axis) {
                    2.0
                } else if is_selected {
                    1.0
                } else {
                    0.0
                };
                let world_n = (rot * local_n).to_array();
                let pbr = [solid.roughness, solid.metallic, state, mat_id];
                let w: [Vec3; 4] = [
                    center + rot * q[0],
                    center + rot * q[1],
                    center + rot * q[2],
                    center + rot * q[3],
                ];
                for idx in [0usize, 1, 2, 0, 2, 3] {
                    out_tris.push(CadVertex {
                        position: w[idx].to_array(),
                        normal: world_n,
                        color: solid.color,
                        pbr,
                    });
                }
            }

            // 12 crisp architectural box edges slightly expanded to prevent z-acne
            let eh = half + Vec3::splat(0.0015);
            let corners = [
                center + rot * Vec3::new(-eh.x, -eh.y, -eh.z),
                center + rot * Vec3::new(eh.x, -eh.y, -eh.z),
                center + rot * Vec3::new(eh.x, -eh.y, eh.z),
                center + rot * Vec3::new(-eh.x, -eh.y, eh.z),
                center + rot * Vec3::new(-eh.x, eh.y, -eh.z),
                center + rot * Vec3::new(eh.x, eh.y, -eh.z),
                center + rot * Vec3::new(eh.x, eh.y, eh.z),
                center + rot * Vec3::new(-eh.x, eh.y, eh.z),
            ];
            let pairs = [
                (0, 1),
                (1, 2),
                (2, 3),
                (3, 0),
                (4, 5),
                (5, 6),
                (6, 7),
                (7, 4),
                (0, 4),
                (1, 5),
                (2, 6),
                (3, 7),
            ];
            for (a, b) in pairs {
                push_edge(out_edges, corners[a], corners[b], edge_col);
            }
        }
        ShapeKind::Cylinder => {
            let segs = 24usize;
            let state = if is_selected { 1.0 } else { 0.0 };
            let pbr = [solid.roughness, solid.metallic, state, mat_id];

            for i in 0..segs {
                let a0 = (i as f32 / segs as f32) * std::f32::consts::TAU;
                let a1 = ((i + 1) as f32 / segs as f32) * std::f32::consts::TAU;
                let (s0, c0) = a0.sin_cos();
                let (s1, c1) = a1.sin_cos();

                let n0 = (rot * Vec3::new(c0, 0.0, s0)).normalize_or_zero();
                let n1 = (rot * Vec3::new(c1, 0.0, s1)).normalize_or_zero();

                let b0 = center + rot * Vec3::new(c0 * half.x, -half.y, s0 * half.z);
                let b1 = center + rot * Vec3::new(c1 * half.x, -half.y, s1 * half.z);
                let t1 = center + rot * Vec3::new(c1 * half.x, half.y, s1 * half.z);
                let t0 = center + rot * Vec3::new(c0 * half.x, half.y, s0 * half.z);

                // Side quad with smooth cylindrical normals
                for (p, n) in [(b0, n0), (b1, n1), (t1, n1), (b0, n0), (t1, n1), (t0, n0)] {
                    out_tris.push(CadVertex {
                        position: p.to_array(),
                        normal: n.to_array(),
                        color: solid.color,
                        pbr,
                    });
                }

                // Top cap
                let top_c = center + rot * Vec3::new(0.0, half.y, 0.0);
                let up_n = (rot * Vec3::Y).to_array();
                for p in [top_c, t1, t0] {
                    out_tris.push(CadVertex {
                        position: p.to_array(),
                        normal: up_n,
                        color: solid.color,
                        pbr,
                    });
                }

                // Bottom cap
                let bot_c = center + rot * Vec3::new(0.0, -half.y, 0.0);
                let dn_n = (rot * Vec3::NEG_Y).to_array();
                for p in [bot_c, b0, b1] {
                    out_tris.push(CadVertex {
                        position: p.to_array(),
                        normal: dn_n,
                        color: solid.color,
                        pbr,
                    });
                }

                if is_selected {
                    push_edge(out_edges, t0 + Vec3::Y * 0.002, t1 + Vec3::Y * 0.002, edge_col);
                }
            }
        }
        ShapeKind::GableRoof => {
            let state = if is_selected { 1.0 } else { 0.0 };
            let pbr = [solid.roughness, solid.metallic, state, mat_id];

            let blf = center + rot * Vec3::new(-half.x, -half.y, half.z);
            let brf = center + rot * Vec3::new(half.x, -half.y, half.z);
            let brb = center + rot * Vec3::new(half.x, -half.y, -half.z);
            let blb = center + rot * Vec3::new(-half.x, -half.y, -half.z);
            let rf = center + rot * Vec3::new(0.0, half.y, half.z);
            let rb = center + rot * Vec3::new(0.0, half.y, -half.z);

            let mut push_tri = |a: Vec3, b: Vec3, c: Vec3| {
                let n = (b - a).cross(c - a).normalize_or_zero().to_array();
                for p in [a, b, c] {
                    out_tris.push(CadVertex {
                        position: p.to_array(),
                        normal: n,
                        color: solid.color,
                        pbr,
                    });
                }
            };

            // Front & Back Gables
            push_tri(blf, brf, rf);
            push_tri(brb, blb, rb);
            // Left Slope
            push_tri(blb, blf, rf);
            push_tri(blb, rf, rb);
            // Right Slope
            push_tri(brf, brb, rb);
            push_tri(brf, rb, rf);
            // Bottom Soffit
            push_tri(blb, brb, brf);
            push_tri(blb, brf, blf);

            for (a, b) in [
                (blf, brf),
                (brf, rf),
                (rf, blf),
                (blb, brb),
                (brb, rb),
                (rb, blb),
                (rf, rb),
                (blf, blb),
                (brf, brb),
            ] {
                push_edge(out_edges, a + Vec3::Y * 0.002, b + Vec3::Y * 0.002, edge_col);
            }
        }
        ShapeKind::CustomMesh { positions, normals } => {
            let state = if is_selected { 1.0 } else { 0.0 };
            let pbr = [solid.roughness, solid.metallic, state, mat_id];
            let full_size = solid.size_mm * MM_TO_M;

            for (i, pos) in positions.iter().enumerate() {
                let local_p = Vec3::from_array(*pos) * full_size;
                let world_p = center + rot * local_p;
                let raw_n = normals.get(i).copied().unwrap_or([0.0, 1.0, 0.0]);
                let world_n = (rot * Vec3::from_array(raw_n)).normalize_or_zero();
                out_tris.push(CadVertex {
                    position: world_p.to_array(),
                    normal: world_n.to_array(),
                    color: solid.color,
                    pbr,
                });
            }
        }
    }
}

fn push_edge(out: &mut Vec<CadVertex>, a: Vec3, b: Vec3, color: [f32; 4]) {
    let dummy = [1.0, 0.0, 0.0, 0.0];
    out.push(CadVertex {
        position: a.to_array(),
        normal: [0.0, 1.0, 0.0],
        color,
        pbr: dummy,
    });
    out.push(CadVertex {
        position: b.to_array(),
        normal: [0.0, 1.0, 0.0],
        color,
        pbr: dummy,
    });
}

/// GPU Renderer managing Shadow Map (`2048x2048`), Sky Dome, Infinite Grid, PBR Meshes, and CAD Edges.
pub struct CadGpuRenderer {
    uniform_buffer: wgpu::Buffer,
    uniform_only_bg: wgpu::BindGroup,
    main_bg: wgpu::BindGroup,
    shadow_view: wgpu::TextureView,
    shadow_pipeline: wgpu::RenderPipeline,
    sky_pipeline: wgpu::RenderPipeline,
    grid_pipeline: wgpu::RenderPipeline,
    opaque_pipeline: wgpu::RenderPipeline,
    transparent_pipeline: wgpu::RenderPipeline,
    edge_pipeline: wgpu::RenderPipeline,
    opaque_vb: Option<wgpu::Buffer>,
    opaque_count: u32,
    transparent_vb: Option<wgpu::Buffer>,
    transparent_count: u32,
    edge_vb: Option<wgpu::Buffer>,
    edge_count: u32,
}

impl CadGpuRenderer {
    pub fn new(
        device: &wgpu::Device,
        target_format: wgpu::TextureFormat,
        msaa_samples: u32,
    ) -> Self {
        let uniform_buffer = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("ForgeOS Scene Uniform"),
            size: std::mem::size_of::<SceneUniform>() as wgpu::BufferAddress,
            usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });

        let shadow_tex = device.create_texture(&wgpu::TextureDescriptor {
            label: Some("ForgeOS Directional Shadow Map"),
            size: wgpu::Extent3d {
                width: SHADOW_MAP_SIZE,
                height: SHADOW_MAP_SIZE,
                depth_or_array_layers: 1,
            },
            mip_level_count: 1,
            sample_count: 1,
            dimension: wgpu::TextureDimension::D2,
            format: wgpu::TextureFormat::Depth32Float,
            usage: wgpu::TextureUsages::RENDER_ATTACHMENT | wgpu::TextureUsages::TEXTURE_BINDING,
            view_formats: &[],
        });
        let shadow_view = shadow_tex.create_view(&wgpu::TextureViewDescriptor::default());

        let shadow_sampler = device.create_sampler(&wgpu::SamplerDescriptor {
            label: Some("ForgeOS PCF Shadow Sampler"),
            address_mode_u: wgpu::AddressMode::ClampToEdge,
            address_mode_v: wgpu::AddressMode::ClampToEdge,
            address_mode_w: wgpu::AddressMode::ClampToEdge,
            mag_filter: wgpu::FilterMode::Linear,
            min_filter: wgpu::FilterMode::Linear,
            compare: Some(wgpu::CompareFunction::LessEqual),
            ..Default::default()
        });

        // BindGroupLayout 1: Uniform only (used by Shadow Pass & Sky Pass)
        let uniform_only_bgl = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
            label: Some("ForgeOS Uniform-Only BGL"),
            entries: &[wgpu::BindGroupLayoutEntry {
                binding: 0,
                visibility: wgpu::ShaderStages::VERTEX_FRAGMENT,
                ty: wgpu::BindingType::Buffer {
                    ty: wgpu::BufferBindingType::Uniform,
                    has_dynamic_offset: false,
                    min_binding_size: None,
                },
                count: None,
            }],
        });

        let uniform_only_bg = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("ForgeOS Uniform-Only BG"),
            layout: &uniform_only_bgl,
            entries: &[wgpu::BindGroupEntry {
                binding: 0,
                resource: uniform_buffer.as_entire_binding(),
            }],
        });

        // BindGroupLayout 2: Uniform + Shadow Map + PCF Sampler (used by Grid, PBR & Edges)
        let main_bgl = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
            label: Some("ForgeOS Main PBR BGL"),
            entries: &[
                wgpu::BindGroupLayoutEntry {
                    binding: 0,
                    visibility: wgpu::ShaderStages::VERTEX_FRAGMENT,
                    ty: wgpu::BindingType::Buffer {
                        ty: wgpu::BufferBindingType::Uniform,
                        has_dynamic_offset: false,
                        min_binding_size: None,
                    },
                    count: None,
                },
                wgpu::BindGroupLayoutEntry {
                    binding: 1,
                    visibility: wgpu::ShaderStages::FRAGMENT,
                    ty: wgpu::BindingType::Texture {
                        sample_type: wgpu::TextureSampleType::Depth,
                        view_dimension: wgpu::TextureViewDimension::D2,
                        multisampled: false,
                    },
                    count: None,
                },
                wgpu::BindGroupLayoutEntry {
                    binding: 2,
                    visibility: wgpu::ShaderStages::FRAGMENT,
                    ty: wgpu::BindingType::Sampler(wgpu::SamplerBindingType::Comparison),
                    count: None,
                },
            ],
        });

        let main_bg = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("ForgeOS Main PBR BG"),
            layout: &main_bgl,
            entries: &[
                wgpu::BindGroupEntry {
                    binding: 0,
                    resource: uniform_buffer.as_entire_binding(),
                },
                wgpu::BindGroupEntry {
                    binding: 1,
                    resource: wgpu::BindingResource::TextureView(&shadow_view),
                },
                wgpu::BindGroupEntry {
                    binding: 2,
                    resource: wgpu::BindingResource::Sampler(&shadow_sampler),
                },
            ],
        });

        let uniform_only_layout = device.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor {
            label: Some("ForgeOS Uniform-Only PipelineLayout"),
            bind_group_layouts: &[&uniform_only_bgl],
            push_constant_ranges: &[],
        });

        let main_layout = device.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor {
            label: Some("ForgeOS Main PipelineLayout"),
            bind_group_layouts: &[&main_bgl],
            push_constant_ranges: &[],
        });

        let shadow_shader = device.create_shader_module(wgpu::ShaderModuleDescriptor {
            label: Some("ForgeOS Shadow WGSL"),
            source: wgpu::ShaderSource::Wgsl(include_str!("shaders/shadow.wgsl").into()),
        });
        let sky_shader = device.create_shader_module(wgpu::ShaderModuleDescriptor {
            label: Some("ForgeOS Sky WGSL"),
            source: wgpu::ShaderSource::Wgsl(include_str!("shaders/sky.wgsl").into()),
        });
        let grid_shader = device.create_shader_module(wgpu::ShaderModuleDescriptor {
            label: Some("ForgeOS Grid WGSL"),
            source: wgpu::ShaderSource::Wgsl(include_str!("shaders/grid.wgsl").into()),
        });
        let pbr_shader = device.create_shader_module(wgpu::ShaderModuleDescriptor {
            label: Some("ForgeOS PBR WGSL"),
            source: wgpu::ShaderSource::Wgsl(include_str!("shaders/cad_pbr.wgsl").into()),
        });

        let msaa = wgpu::MultisampleState {
            count: msaa_samples,
            mask: !0,
            alpha_to_coverage_enabled: false,
        };

        let shadow_pipeline = device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
            label: Some("ForgeOS Shadow Pipeline"),
            layout: Some(&uniform_only_layout),
            vertex: wgpu::VertexState {
                module: &shadow_shader,
                entry_point: Some("vs_shadow"),
                buffers: &[CadVertex::LAYOUT],
                compilation_options: Default::default(),
            },
            fragment: None,
            primitive: wgpu::PrimitiveState {
                topology: wgpu::PrimitiveTopology::TriangleList,
                cull_mode: None,
                ..Default::default()
            },
            depth_stencil: Some(wgpu::DepthStencilState {
                format: wgpu::TextureFormat::Depth32Float,
                depth_write_enabled: true,
                depth_compare: wgpu::CompareFunction::LessEqual,
                stencil: wgpu::StencilState::default(),
                bias: wgpu::DepthBiasState {
                    constant: 2,
                    slope_scale: 2.0,
                    clamp: 0.0,
                },
            }),
            multisample: wgpu::MultisampleState::default(),
            multiview: None,
            cache: None,
        });

        let sky_pipeline = device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
            label: Some("ForgeOS Sky Pipeline"),
            layout: Some(&uniform_only_layout),
            vertex: wgpu::VertexState {
                module: &sky_shader,
                entry_point: Some("vs_sky"),
                buffers: &[],
                compilation_options: Default::default(),
            },
            fragment: Some(wgpu::FragmentState {
                module: &sky_shader,
                entry_point: Some("fs_sky"),
                targets: &[Some(wgpu::ColorTargetState {
                    format: target_format,
                    blend: None,
                    write_mask: wgpu::ColorWrites::ALL,
                })],
                compilation_options: Default::default(),
            }),
            primitive: wgpu::PrimitiveState::default(),
            depth_stencil: Some(wgpu::DepthStencilState {
                format: wgpu::TextureFormat::Depth32Float,
                depth_write_enabled: false,
                depth_compare: wgpu::CompareFunction::Always,
                stencil: wgpu::StencilState::default(),
                bias: wgpu::DepthBiasState::default(),
            }),
            multisample: msaa,
            multiview: None,
            cache: None,
        });

        let grid_pipeline = device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
            label: Some("ForgeOS Grid Pipeline"),
            layout: Some(&main_layout),
            vertex: wgpu::VertexState {
                module: &grid_shader,
                entry_point: Some("vs_main"),
                buffers: &[],
                compilation_options: Default::default(),
            },
            fragment: Some(wgpu::FragmentState {
                module: &grid_shader,
                entry_point: Some("fs_main"),
                targets: &[Some(wgpu::ColorTargetState {
                    format: target_format,
                    blend: Some(wgpu::BlendState::ALPHA_BLENDING),
                    write_mask: wgpu::ColorWrites::ALL,
                })],
                compilation_options: Default::default(),
            }),
            primitive: wgpu::PrimitiveState::default(),
            depth_stencil: Some(wgpu::DepthStencilState {
                format: wgpu::TextureFormat::Depth32Float,
                depth_write_enabled: true,
                depth_compare: wgpu::CompareFunction::LessEqual,
                stencil: wgpu::StencilState::default(),
                bias: wgpu::DepthBiasState::default(),
            }),
            multisample: msaa,
            multiview: None,
            cache: None,
        });

        let mk_mesh_pipeline = |label: &str,
                                topology: wgpu::PrimitiveTopology,
                                frag_entry: &str,
                                depth_write: bool,
                                cull: Option<wgpu::Face>| {
            device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
                label: Some(label),
                layout: Some(&main_layout),
                vertex: wgpu::VertexState {
                    module: &pbr_shader,
                    entry_point: Some("vs_main"),
                    buffers: &[CadVertex::LAYOUT],
                    compilation_options: Default::default(),
                },
                fragment: Some(wgpu::FragmentState {
                    module: &pbr_shader,
                    entry_point: Some(frag_entry),
                    targets: &[Some(wgpu::ColorTargetState {
                        format: target_format,
                        blend: Some(wgpu::BlendState::ALPHA_BLENDING),
                        write_mask: wgpu::ColorWrites::ALL,
                    })],
                    compilation_options: Default::default(),
                }),
                primitive: wgpu::PrimitiveState {
                    topology,
                    cull_mode: cull,
                    ..Default::default()
                },
                depth_stencil: Some(wgpu::DepthStencilState {
                    format: wgpu::TextureFormat::Depth32Float,
                    depth_write_enabled: depth_write,
                    depth_compare: wgpu::CompareFunction::LessEqual,
                    stencil: wgpu::StencilState::default(),
                    bias: wgpu::DepthBiasState::default(),
                }),
                multisample: msaa,
                multiview: None,
                cache: None,
            })
        };

        let opaque_pipeline = mk_mesh_pipeline(
            "ForgeOS Opaque PBR",
            wgpu::PrimitiveTopology::TriangleList,
            "fs_main",
            true,
            None,
        );
        let transparent_pipeline = mk_mesh_pipeline(
            "ForgeOS Transparent PBR",
            wgpu::PrimitiveTopology::TriangleList,
            "fs_main",
            false,
            None,
        );
        let edge_pipeline = mk_mesh_pipeline(
            "ForgeOS Crisp Architectural Edges",
            wgpu::PrimitiveTopology::LineList,
            "fs_edge",
            false,
            None,
        );

        Self {
            uniform_buffer,
            uniform_only_bg,
            main_bg,
            shadow_view,
            shadow_pipeline,
            sky_pipeline,
            grid_pipeline,
            opaque_pipeline,
            transparent_pipeline,
            edge_pipeline,
            opaque_vb: None,
            opaque_count: 0,
            transparent_vb: None,
            transparent_count: 0,
            edge_vb: None,
            edge_count: 0,
        }
    }

    #[allow(clippy::too_many_arguments)]
    pub fn prepare(
        &mut self,
        device: &wgpu::Device,
        queue: &wgpu::Queue,
        encoder: &mut wgpu::CommandEncoder,
        camera: &OrbitalCamera,
        aspect: f32,
        sun_elevation_deg: f32,
        sun_azimuth_deg: f32,
        scene_center_m: Vec3,
        scene_radius_m: f32,
        geom: &TessellatedScene,
    ) {
        let elev = sun_elevation_deg.to_radians();
        let azim = sun_azimuth_deg.to_radians();
        let sun_dir = Vec3::new(
            elev.cos() * azim.cos(),
            elev.sin().max(0.08),
            elev.cos() * azim.sin(),
        )
        .normalize();

        let vp = camera.view_proj(aspect);
        let inv_vp = vp.inverse();
        let sun_vp = build_sun_view_proj(sun_dir, scene_center_m, scene_radius_m);
        let eye = camera.eye();

        // Warm sunset vs crisp daylight palette based on solar elevation
        let sunset_t = (1.0 - ((sun_elevation_deg - 10.0) / 24.0)).clamp(0.0, 1.0);
        let zenith = Vec3::new(0.32, 0.56, 0.86).lerp(Vec3::new(0.24, 0.34, 0.58), sunset_t);
        let horizon = Vec3::new(0.84, 0.90, 0.96).lerp(Vec3::new(0.96, 0.74, 0.56), sunset_t);
        let sun_intensity = 2.05 - sunset_t * 0.35;

        let uniform = SceneUniform {
            view_proj: vp.to_cols_array_2d(),
            inv_view_proj: inv_vp.to_cols_array_2d(),
            sun_view_proj: sun_vp.to_cols_array_2d(),
            eye_pos: [eye.x, eye.y, eye.z, 1.0],
            sun_dir: [sun_dir.x, sun_dir.y, sun_dir.z, sun_intensity],
            sky_zenith: [zenith.x, zenith.y, zenith.z, 1.0],
            sky_horizon: [horizon.x, horizon.y, horizon.z, 1.0],
        };
        queue.write_buffer(&self.uniform_buffer, 0, bytemuck::bytes_of(&uniform));

        self.opaque_vb = upload_vb(device, queue, "ForgeOS Opaque VB", &geom.opaque);
        self.opaque_count = geom.opaque.len() as u32;

        self.transparent_vb = upload_vb(device, queue, "ForgeOS Transparent VB", &geom.transparent);
        self.transparent_count = geom.transparent.len() as u32;

        self.edge_vb = upload_vb(device, queue, "ForgeOS Edge VB", &geom.edges);
        self.edge_count = geom.edges.len() as u32;

        // Pass 1 (Offscreen GPU): Render 2048x2048 Directional Sun Shadow Map!
        {
            let mut shadow_pass = encoder.begin_render_pass(&wgpu::RenderPassDescriptor {
                label: Some("ForgeOS Sun Shadow Pass"),
                color_attachments: &[],
                depth_stencil_attachment: Some(wgpu::RenderPassDepthStencilAttachment {
                    view: &self.shadow_view,
                    depth_ops: Some(wgpu::Operations {
                        load: wgpu::LoadOp::Clear(1.0),
                        store: wgpu::StoreOp::Store,
                    }),
                    stencil_ops: None,
                }),
                occlusion_query_set: None,
                timestamp_writes: None,
            });
            if let Some(vb) = &self.opaque_vb {
                if self.opaque_count > 0 {
                    shadow_pass.set_pipeline(&self.shadow_pipeline);
                    shadow_pass.set_bind_group(0, &self.uniform_only_bg, &[]);
                    shadow_pass.set_vertex_buffer(0, vb.slice(..));
                    shadow_pass.draw(0..self.opaque_count, 0..1);
                }
            }
        }
    }

    pub fn paint(&self, render_pass: &mut wgpu::RenderPass<'static>) {
        // 1. Atmospheric Sky Dome
        render_pass.set_pipeline(&self.sky_pipeline);
        render_pass.set_bind_group(0, &self.uniform_only_bg, &[]);
        render_pass.draw(0..3, 0..1);

        // 2. Shadow-Receiving Infinite Architectural Ground & Grid
        render_pass.set_bind_group(0, &self.main_bg, &[]);
        render_pass.set_pipeline(&self.grid_pipeline);
        render_pass.draw(0..6, 0..1);

        // 3. Opaque PBR Solids (with 9-tap PCF shadows & procedural triplanar textures)
        if let Some(vb) = &self.opaque_vb {
            if self.opaque_count > 0 {
                render_pass.set_pipeline(&self.opaque_pipeline);
                render_pass.set_vertex_buffer(0, vb.slice(..));
                render_pass.draw(0..self.opaque_count, 0..1);
            }
        }

        // 4. Crisp Architectural Crease Edges & Selection Highlights
        if let Some(vb) = &self.edge_vb {
            if self.edge_count > 0 {
                render_pass.set_pipeline(&self.edge_pipeline);
                render_pass.set_vertex_buffer(0, vb.slice(..));
                render_pass.draw(0..self.edge_count, 0..1);
            }
        }

        // 5. Transparent Glass, Pool Water & Interactive Ghost Previews
        if let Some(vb) = &self.transparent_vb {
            if self.transparent_count > 0 {
                render_pass.set_pipeline(&self.transparent_pipeline);
                render_pass.set_vertex_buffer(0, vb.slice(..));
                render_pass.draw(0..self.transparent_count, 0..1);
            }
        }
    }
}

fn upload_vb(
    device: &wgpu::Device,
    queue: &wgpu::Queue,
    label: &str,
    verts: &[CadVertex],
) -> Option<wgpu::Buffer> {
    if verts.is_empty() {
        return None;
    }
    let bytes = bytemuck::cast_slice(verts);
    let buf = device.create_buffer(&wgpu::BufferDescriptor {
        label: Some(label),
        size: bytes.len() as wgpu::BufferAddress,
        usage: wgpu::BufferUsages::VERTEX | wgpu::BufferUsages::COPY_DST,
        mapped_at_creation: false,
    });
    queue.write_buffer(&buf, 0, bytes);
    Some(buf)
}
