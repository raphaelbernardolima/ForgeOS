//! ForgeOS Native — `wgpu` PBR 3D Renderer (DirectX 12 / Vulkan / Metal).

use bytemuck::{Pod, Zeroable};
use forge_kernel::{CadScene, SolidId};
use forge_math::{FaceAxis, OrbitalCamera, MM_TO_M};
use glam::Vec3;

#[repr(C)]
#[derive(Clone, Copy, Pod, Zeroable)]
pub struct CameraUniform {
    pub view_proj: [[f32; 4]; 4],
    pub eye_pos: [f32; 4],
    pub sun_dir: [f32; 4],
    pub sky_color: [f32; 4],
    pub horizon_color: [f32; 4],
}

#[repr(C)]
#[derive(Clone, Copy, Pod, Zeroable)]
pub struct CadVertex {
    pub position: [f32; 3],
    pub normal: [f32; 3],
    pub color: [f32; 4],
    pub pbr: [f32; 4], // roughness, metallic, selected, hovered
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

/// Tessellates the arena solids into depth-sorted opaque + transparent vertex streams (in meters).
pub fn build_scene_vertices(
    scene: &CadScene,
    eye_m: Vec3,
    hovered_face: Option<(SolidId, FaceAxis)>,
) -> (Vec<CadVertex>, Vec<CadVertex>) {
    let mut opaque = Vec::with_capacity(scene.solids.len() * 36);
    let mut transparent = Vec::with_capacity(128);

    // Painter's back-to-front ordering by distance to camera eye (clean compositing inside egui_wgpu pass)
    let mut ordered: Vec<(SolidId, f32)> = scene
        .solids
        .iter()
        .map(|(id, s)| (id, (s.center_mm * MM_TO_M).distance_squared(eye_m)))
        .collect();
    ordered.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap_or(std::cmp::Ordering::Equal));

    for (id, _) in ordered {
        let Some(solid) = scene.solids.get(id) else {
            continue;
        };
        let is_selected = scene.selected == Some(id);
        let c = solid.center_mm * MM_TO_M;
        let h = solid.size_mm * (MM_TO_M * 0.5);
        let target_buf = if solid.color[3] < 0.98 {
            &mut transparent
        } else {
            &mut opaque
        };

        let faces: [(FaceAxis, [f32; 3], [Vec3; 4]); 6] = [
            (
                FaceAxis::PosZ,
                [0.0, 0.0, 1.0],
                [
                    Vec3::new(c.x - h.x, c.y - h.y, c.z + h.z),
                    Vec3::new(c.x + h.x, c.y - h.y, c.z + h.z),
                    Vec3::new(c.x + h.x, c.y + h.y, c.z + h.z),
                    Vec3::new(c.x - h.x, c.y + h.y, c.z + h.z),
                ],
            ),
            (
                FaceAxis::NegZ,
                [0.0, 0.0, -1.0],
                [
                    Vec3::new(c.x + h.x, c.y - h.y, c.z - h.z),
                    Vec3::new(c.x - h.x, c.y - h.y, c.z - h.z),
                    Vec3::new(c.x - h.x, c.y + h.y, c.z - h.z),
                    Vec3::new(c.x + h.x, c.y + h.y, c.z - h.z),
                ],
            ),
            (
                FaceAxis::PosX,
                [1.0, 0.0, 0.0],
                [
                    Vec3::new(c.x + h.x, c.y - h.y, c.z + h.z),
                    Vec3::new(c.x + h.x, c.y - h.y, c.z - h.z),
                    Vec3::new(c.x + h.x, c.y + h.y, c.z - h.z),
                    Vec3::new(c.x + h.x, c.y + h.y, c.z + h.z),
                ],
            ),
            (
                FaceAxis::NegX,
                [-1.0, 0.0, 0.0],
                [
                    Vec3::new(c.x - h.x, c.y - h.y, c.z - h.z),
                    Vec3::new(c.x - h.x, c.y - h.y, c.z + h.z),
                    Vec3::new(c.x - h.x, c.y + h.y, c.z + h.z),
                    Vec3::new(c.x - h.x, c.y + h.y, c.z - h.z),
                ],
            ),
            (
                FaceAxis::PosY,
                [0.0, 1.0, 0.0],
                [
                    Vec3::new(c.x - h.x, c.y + h.y, c.z + h.z),
                    Vec3::new(c.x + h.x, c.y + h.y, c.z + h.z),
                    Vec3::new(c.x + h.x, c.y + h.y, c.z - h.z),
                    Vec3::new(c.x - h.x, c.y + h.y, c.z - h.z),
                ],
            ),
            (
                FaceAxis::NegY,
                [0.0, -1.0, 0.0],
                [
                    Vec3::new(c.x - h.x, c.y - h.y, c.z - h.z),
                    Vec3::new(c.x + h.x, c.y - h.y, c.z - h.z),
                    Vec3::new(c.x + h.x, c.y - h.y, c.z + h.z),
                    Vec3::new(c.x - h.x, c.y - h.y, c.z + h.z),
                ],
            ),
        ];

        for (face, normal, q) in faces {
            let is_face_hovered = hovered_face == Some((id, face));
            let pbr = [
                solid.roughness,
                solid.metallic,
                if is_selected { 1.0 } else { 0.0 },
                if is_face_hovered { 1.0 } else { 0.0 },
            ];
            let mk = |p: Vec3| CadVertex {
                position: p.to_array(),
                normal,
                color: solid.color,
                pbr,
            };
            // Two counter-clockwise triangles per face
            target_buf.push(mk(q[0]));
            target_buf.push(mk(q[1]));
            target_buf.push(mk(q[2]));
            target_buf.push(mk(q[0]));
            target_buf.push(mk(q[2]));
            target_buf.push(mk(q[3]));
        }
    }

    (opaque, transparent)
}

/// GPU resources stored inside `egui_wgpu::RenderState::renderer` paint callback map.
pub struct CadGpuRenderer {
    camera_buffer: wgpu::Buffer,
    camera_bind_group: wgpu::BindGroup,
    grid_pipeline: wgpu::RenderPipeline,
    opaque_pipeline: wgpu::RenderPipeline,
    transparent_pipeline: wgpu::RenderPipeline,
    opaque_vertex_buffer: Option<wgpu::Buffer>,
    opaque_vertex_count: u32,
    transparent_vertex_buffer: Option<wgpu::Buffer>,
    transparent_vertex_count: u32,
}

impl CadGpuRenderer {
    pub fn new(device: &wgpu::Device, target_format: wgpu::TextureFormat) -> Self {
        let camera_buffer = device.create_buffer(&wgpu::BufferDescriptor {
            label: Some("ForgeOS Camera Uniform"),
            size: std::mem::size_of::<CameraUniform>() as wgpu::BufferAddress,
            usage: wgpu::BufferUsages::UNIFORM | wgpu::BufferUsages::COPY_DST,
            mapped_at_creation: false,
        });

        let bind_group_layout = device.create_bind_group_layout(&wgpu::BindGroupLayoutDescriptor {
            label: Some("ForgeOS Camera BindGroupLayout"),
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

        let camera_bind_group = device.create_bind_group(&wgpu::BindGroupDescriptor {
            label: Some("ForgeOS Camera BindGroup"),
            layout: &bind_group_layout,
            entries: &[wgpu::BindGroupEntry {
                binding: 0,
                resource: camera_buffer.as_entire_binding(),
            }],
        });

        let pipeline_layout = device.create_pipeline_layout(&wgpu::PipelineLayoutDescriptor {
            label: Some("ForgeOS Pipeline Layout"),
            bind_group_layouts: &[&bind_group_layout],
            push_constant_ranges: &[],
        });

        let grid_shader = device.create_shader_module(wgpu::ShaderModuleDescriptor {
            label: Some("ForgeOS Infinite Grid WGSL"),
            source: wgpu::ShaderSource::Wgsl(include_str!("shaders/grid.wgsl").into()),
        });

        let pbr_shader = device.create_shader_module(wgpu::ShaderModuleDescriptor {
            label: Some("ForgeOS PBR WGSL"),
            source: wgpu::ShaderSource::Wgsl(include_str!("shaders/cad_pbr.wgsl").into()),
        });

        let grid_pipeline = device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
            label: Some("ForgeOS Grid Pipeline"),
            layout: Some(&pipeline_layout),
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
            primitive: wgpu::PrimitiveState {
                topology: wgpu::PrimitiveTopology::TriangleList,
                cull_mode: None,
                ..Default::default()
            },
            depth_stencil: None,
            multisample: wgpu::MultisampleState::default(),
            multiview: None,
            cache: None,
        });

        let mk_pbr_pipeline = |label: &str, cull: Option<wgpu::Face>| {
            device.create_render_pipeline(&wgpu::RenderPipelineDescriptor {
                label: Some(label),
                layout: Some(&pipeline_layout),
                vertex: wgpu::VertexState {
                    module: &pbr_shader,
                    entry_point: Some("vs_main"),
                    buffers: &[CadVertex::LAYOUT],
                    compilation_options: Default::default(),
                },
                fragment: Some(wgpu::FragmentState {
                    module: &pbr_shader,
                    entry_point: Some("fs_main"),
                    targets: &[Some(wgpu::ColorTargetState {
                        format: target_format,
                        blend: Some(wgpu::BlendState::ALPHA_BLENDING),
                        write_mask: wgpu::ColorWrites::ALL,
                    })],
                    compilation_options: Default::default(),
                }),
                primitive: wgpu::PrimitiveState {
                    topology: wgpu::PrimitiveTopology::TriangleList,
                    cull_mode: cull,
                    ..Default::default()
                },
                depth_stencil: None,
                multisample: wgpu::MultisampleState::default(),
                multiview: None,
                cache: None,
            })
        };

        let opaque_pipeline = mk_pbr_pipeline("ForgeOS Opaque PBR", Some(wgpu::Face::Back));
        let transparent_pipeline = mk_pbr_pipeline("ForgeOS Transparent Glass/Water", None);

        Self {
            camera_buffer,
            camera_bind_group,
            grid_pipeline,
            opaque_pipeline,
            transparent_pipeline,
            opaque_vertex_buffer: None,
            opaque_vertex_count: 0,
            transparent_vertex_buffer: None,
            transparent_vertex_count: 0,
        }
    }

    pub fn prepare(
        &mut self,
        device: &wgpu::Device,
        queue: &wgpu::Queue,
        camera: &OrbitalCamera,
        aspect: f32,
        sun_elevation_deg: f32,
        opaque: &[CadVertex],
        transparent: &[CadVertex],
    ) {
        let elev = sun_elevation_deg.to_radians();
        let sun_dir = Vec3::new(0.65 * elev.cos(), elev.sin().max(0.12), 0.52 * elev.cos()).normalize();
        let eye = camera.eye();
        let uniform = CameraUniform {
            view_proj: camera.view_proj(aspect).to_cols_array_2d(),
            eye_pos: [eye.x, eye.y, eye.z, 1.0],
            sun_dir: [sun_dir.x, sun_dir.y, sun_dir.z, 1.85],
            sky_color: [0.68, 0.83, 0.96, 26.0],
            horizon_color: [0.87, 0.91, 0.95, 78.0],
        };
        queue.write_buffer(&self.camera_buffer, 0, bytemuck::bytes_of(&uniform));

        self.opaque_vertex_count = opaque.len() as u32;
        if !opaque.is_empty() {
            let bytes = bytemuck::cast_slice(opaque);
            let buf = device.create_buffer(&wgpu::BufferDescriptor {
                label: Some("ForgeOS Opaque VB"),
                size: bytes.len() as wgpu::BufferAddress,
                usage: wgpu::BufferUsages::VERTEX | wgpu::BufferUsages::COPY_DST,
                mapped_at_creation: false,
            });
            queue.write_buffer(&buf, 0, bytes);
            self.opaque_vertex_buffer = Some(buf);
        } else {
            self.opaque_vertex_buffer = None;
        }

        self.transparent_vertex_count = transparent.len() as u32;
        if !transparent.is_empty() {
            let bytes = bytemuck::cast_slice(transparent);
            let buf = device.create_buffer(&wgpu::BufferDescriptor {
                label: Some("ForgeOS Transparent VB"),
                size: bytes.len() as wgpu::BufferAddress,
                usage: wgpu::BufferUsages::VERTEX | wgpu::BufferUsages::COPY_DST,
                mapped_at_creation: false,
            });
            queue.write_buffer(&buf, 0, bytes);
            self.transparent_vertex_buffer = Some(buf);
        } else {
            self.transparent_vertex_buffer = None;
        }
    }

    pub fn paint<'rp>(&'rp self, render_pass: &mut wgpu::RenderPass<'rp>) {
        render_pass.set_bind_group(0, &self.camera_bind_group, &[]);

        // 1. Infinite anti-aliased architectural grid
        render_pass.set_pipeline(&self.grid_pipeline);
        render_pass.draw(0..6, 0..1);

        // 2. Opaque PBR solids
        if let Some(vb) = &self.opaque_vertex_buffer {
            if self.opaque_vertex_count > 0 {
                render_pass.set_pipeline(&self.opaque_pipeline);
                render_pass.set_vertex_buffer(0, vb.slice(..));
                render_pass.draw(0..self.opaque_vertex_count, 0..1);
            }
        }

        // 3. Transparent glass & pool water
        if let Some(vb) = &self.transparent_vertex_buffer {
            if self.transparent_vertex_count > 0 {
                render_pass.set_pipeline(&self.transparent_pipeline);
                render_pass.set_vertex_buffer(0, vb.slice(..));
                render_pass.draw(0..self.transparent_vertex_count, 0..1);
            }
        }
    }
}
