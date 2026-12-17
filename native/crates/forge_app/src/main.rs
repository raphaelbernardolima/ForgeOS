//! ForgeOS Studio Desktop — Native Rust + wgpu (DX12/Vulkan/Metal) + egui CAD Application.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::sync::Arc;

use eframe::egui;
use egui_wgpu::{Callback, CallbackResources, CallbackTrait, ScreenDescriptor};
use forge_kernel::{CadScene, CadSolid, MaterialPreset, SolidId};
use forge_math::{snap_mm, FaceAxis, OrbitalCamera, M_TO_MM};
use forge_render::{build_scene_vertices, CadGpuRenderer, CadVertex};
use glam::{Vec2, Vec3};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum ActiveTool {
    Select,
    PushPull,
    CreateBox,
}

struct ViewportRenderCallback {
    camera: OrbitalCamera,
    aspect: f32,
    sun_elevation_deg: f32,
    opaque: Arc<Vec<CadVertex>>,
    transparent: Arc<Vec<CadVertex>>,
}

impl CallbackTrait for ViewportRenderCallback {
    fn prepare(
        &self,
        device: &wgpu::Device,
        queue: &wgpu::Queue,
        _screen_descriptor: &ScreenDescriptor,
        _egui_encoder: &mut wgpu::CommandEncoder,
        resources: &mut CallbackResources,
    ) -> Vec<wgpu::CommandBuffer> {
        if let Some(renderer) = resources.get_mut::<CadGpuRenderer>() {
            renderer.prepare(
                device,
                queue,
                &self.camera,
                self.aspect,
                self.sun_elevation_deg,
                &self.opaque,
                &self.transparent,
            );
        }
        Vec::new()
    }

    fn paint(
        &self,
        _info: egui::PaintCallbackInfo,
        render_pass: &mut wgpu::RenderPass<'static>,
        resources: &CallbackResources,
    ) {
        if let Some(renderer) = resources.get::<CadGpuRenderer>() {
            renderer.paint(render_pass);
        }
    }
}

struct ForgeStudioApp {
    scene: CadScene,
    camera: OrbitalCamera,
    tool: ActiveTool,
    new_box_material: MaterialPreset,
    sun_elevation_deg: f32,
    hovered_face: Option<(SolidId, FaceAxis)>,
    push_pull_drag: Option<(SolidId, FaceAxis)>,
    status_hint: String,
}

impl ForgeStudioApp {
    fn new(cc: &eframe::CreationContext<'_>) -> Self {
        // Initialize native wgpu PBR renderer inside egui_wgpu callback resources
        if let Some(render_state) = &cc.wgpu_render_state {
            let gpu_renderer = CadGpuRenderer::new(&render_state.device, render_state.target_format);
            render_state
                .renderer
                .write()
                .callback_resources
                .insert(gpu_renderer);
        }

        // Clean light architectural theme (Forge Teal accent #0F3D3E)
        let mut visuals = egui::Visuals::light();
        visuals.selection.bg_fill = egui::Color32::from_rgb(15, 61, 62);
        visuals.selection.stroke = egui::Stroke::new(1.0, egui::Color32::WHITE);
        visuals.window_rounding = egui::Rounding::same(10.0);
        cc.egui_ctx.set_visuals(visuals);

        let scene = CadScene::new_architectural_pavilion();
        let mut camera = OrbitalCamera::default();
        camera.fit_bounds(scene.bounds_meters());

        Self {
            scene,
            camera,
            tool: ActiveTool::Select,
            new_box_material: MaterialPreset::Concrete,
            sun_elevation_deg: 46.0,
            hovered_face: None,
            push_pull_drag: None,
            status_hint: "Botão Direito: Orbitar · Shift+Direito: Pan · Scroll: Zoom · P: Empurrar/Puxar".to_string(),
        }
    }

    fn handle_shortcuts(&mut self, ctx: &egui::Context) {
        if ctx.wants_keyboard_input() {
            return;
        }
        ctx.input(|i| {
            if i.modifiers.ctrl && i.key_pressed(egui::Key::Z) {
                if self.scene.undo() {
                    self.status_hint = "Desfeito (Ctrl+Z)".to_string();
                }
            }
            if i.modifiers.ctrl && i.key_pressed(egui::Key::Y) {
                if self.scene.redo() {
                    self.status_hint = "Refeito (Ctrl+Y)".to_string();
                }
            }
            if i.modifiers.ctrl && i.key_pressed(egui::Key::D) {
                if self.scene.duplicate_selected().is_some() {
                    self.status_hint = "Peça duplicada (Ctrl+D)".to_string();
                }
            }
            if i.key_pressed(egui::Key::Delete) || i.key_pressed(egui::Key::Backspace) {
                if self.scene.delete_selected() {
                    self.status_hint = "Peça removida".to_string();
                }
            }
            if i.key_pressed(egui::Key::V) {
                self.tool = ActiveTool::Select;
            }
            if i.key_pressed(egui::Key::P) {
                self.tool = ActiveTool::PushPull;
            }
            if i.key_pressed(egui::Key::B) {
                self.tool = ActiveTool::CreateBox;
            }
            if i.key_pressed(egui::Key::F) {
                self.camera.fit_bounds(self.scene.bounds_meters());
                self.status_hint = "Câmera enquadrada na cena (F)".to_string();
            }
        });
    }
}

impl eframe::App for ForgeStudioApp {
    fn update(&mut self, ctx: &egui::Context, _frame: &mut eframe::Frame) {
        self.handle_shortcuts(ctx);

        // 1. Minimalist Top Bar
        egui::TopBottomPanel::top("forge_topbar")
            .exact_height(44.0)
            .show(ctx, |ui| {
                ui.horizontal_centered(|ui| {
                    ui.strong(
                        egui::RichText::new("ForgeOS Studio")
                            .size(15.0)
                            .color(egui::Color32::from_rgb(15, 61, 62)),
                    );
                    ui.label(
                        egui::RichText::new("v0.1 Native Rust · wgpu")
                            .size(11.0)
                            .color(egui::Color32::from_gray(110)),
                    );
                    ui.separator();

                    if ui.button("Pavilhão 3D").clicked() {
                        self.scene = CadScene::new_architectural_pavilion();
                        self.camera.fit_bounds(self.scene.bounds_meters());
                    }
                    if ui.button("Terreno Livre").clicked() {
                        self.scene = CadScene::new_empty();
                        self.camera.fit_bounds(self.scene.bounds_meters());
                    }
                    ui.separator();

                    if ui.button("↩ Desfazer").clicked() {
                        self.scene.undo();
                    }
                    if ui.button("↪ Refazer").clicked() {
                        self.scene.redo();
                    }
                    if ui.button("Enquadrar (F)").clicked() {
                        self.camera.fit_bounds(self.scene.bounds_meters());
                    }

                    ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                        ui.add(
                            egui::Slider::new(&mut self.sun_elevation_deg, 12.0..=82.0)
                                .text("Sol °")
                                .max_decimals(0),
                        );
                    });
                });
            });

        // 2. Clean Left Tool Rail
        egui::SidePanel::left("forge_tools")
            .resizable(false)
            .exact_width(142.0)
            .show(ctx, |ui| {
                ui.add_space(8.0);
                ui.label(egui::RichText::new("FERRAMENTAS").size(10.0).strong().color(egui::Color32::GRAY));
                ui.add_space(6.0);

                if ui
                    .selectable_label(self.tool == ActiveTool::Select, "Selecionar (V)")
                    .clicked()
                {
                    self.tool = ActiveTool::Select;
                }
                if ui
                    .selectable_label(self.tool == ActiveTool::PushPull, "Empurrar/Puxar (P)")
                    .clicked()
                {
                    self.tool = ActiveTool::PushPull;
                }
                if ui
                    .selectable_label(self.tool == ActiveTool::CreateBox, "Criar Bloco (B)")
                    .clicked()
                {
                    self.tool = ActiveTool::CreateBox;
                }

                ui.add_space(12.0);
                ui.separator();
                ui.add_space(6.0);
                ui.label(egui::RichText::new("AÇÕES").size(10.0).strong().color(egui::Color32::GRAY));
                ui.add_space(6.0);

                if ui.button("Duplicar (Ctrl+D)").clicked() {
                    self.scene.duplicate_selected();
                }
                if ui.button("Excluir (Del)").clicked() {
                    self.scene.delete_selected();
                }

                if self.tool == ActiveTool::CreateBox {
                    ui.add_space(12.0);
                    ui.separator();
                    ui.add_space(6.0);
                    ui.label(egui::RichText::new("MATERIAL NOVO").size(10.0).strong().color(egui::Color32::GRAY));
                    for preset in MaterialPreset::ALL {
                        if ui
                            .selectable_label(self.new_box_material == preset, preset.label())
                            .clicked()
                        {
                            self.new_box_material = preset;
                        }
                    }
                }
            });

        // 3. Clean Right Inspector (Human-friendly: Name, Size, Material, Scene List)
        egui::SidePanel::right("forge_inspector")
            .resizable(true)
            .default_width(250.0)
            .min_width(220.0)
            .show(ctx, |ui| {
                ui.add_space(8.0);
                ui.label(egui::RichText::new("PROPRIEDADES").size(10.0).strong().color(egui::Color32::GRAY));
                ui.add_space(6.0);

                if let Some(sel_id) = self.scene.selected {
                    if let Some(solid) = self.scene.solids.get_mut(sel_id) {
                        ui.horizontal(|ui| {
                            ui.label("Nome:");
                            ui.text_edit_singleline(&mut solid.name);
                        });
                        ui.add_space(6.0);
                        ui.label(egui::RichText::new("Tamanho (mm)").size(11.0).strong());
                        ui.horizontal(|ui| {
                            ui.label("L");
                            ui.add(egui::DragValue::new(&mut solid.size_mm.x).speed(25.0).range(40.0..=30000.0));
                            ui.label("H");
                            ui.add(egui::DragValue::new(&mut solid.size_mm.y).speed(25.0).range(40.0..=30000.0));
                            ui.label("P");
                            ui.add(egui::DragValue::new(&mut solid.size_mm.z).speed(25.0).range(40.0..=30000.0));
                        });

                        ui.add_space(8.0);
                        ui.label(egui::RichText::new("Material PBR").size(11.0).strong());
                        for preset in MaterialPreset::ALL {
                            if ui
                                .selectable_label(solid.material == preset, preset.label())
                                .clicked()
                            {
                                solid.apply_material(preset);
                            }
                        }
                    }
                } else {
                    ui.label(
                        egui::RichText::new("Clique em qualquer peça no 3D para editar tamanho ou material.")
                            .size(12.0)
                            .color(egui::Color32::GRAY),
                    );
                }

                ui.add_space(12.0);
                ui.separator();
                ui.add_space(6.0);
                ui.label(
                    egui::RichText::new(format!("PEÇAS NA CENA ({})", self.scene.solids.len()))
                        .size(10.0)
                        .strong()
                        .color(egui::Color32::GRAY),
                );
                egui::ScrollArea::vertical().show(ui, |ui| {
                    let ids: Vec<(SolidId, String)> = self
                        .scene
                        .solids
                        .iter()
                        .map(|(id, s)| (id, s.name.clone()))
                        .collect();
                    for (id, name) in ids {
                        if ui
                            .selectable_label(self.scene.selected == Some(id), name)
                            .clicked()
                        {
                            self.scene.selected = Some(id);
                        }
                    }
                });
            });

        // 4. Minimal Status Footer
        egui::TopBottomPanel::bottom("forge_status")
            .exact_height(26.0)
            .show(ctx, |ui| {
                ui.horizontal_centered(|ui| {
                    ui.label(egui::RichText::new(&self.status_hint).size(11.0).color(egui::Color32::from_gray(90)));
                    ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                        ui.label(
                            egui::RichText::new(format!("Peças: {}", self.scene.solids.len()))
                                .size(11.0)
                                .strong(),
                        );
                    });
                });
            });

        // 5. Native 3D wgpu Viewport
        egui::CentralPanel::default()
            .frame(egui::Frame::none().fill(egui::Color32::from_rgb(220, 232, 244)))
            .show(ctx, |ui| {
                let (rect, response) =
                    ui.allocate_exact_size(ui.available_size(), egui::Sense::click_and_drag());
                let viewport_size = Vec2::new(rect.width().max(1.0), rect.height().max(1.0));

                // Camera Orbit / Pan / Zoom
                if response.dragged_by(egui::PointerButton::Secondary)
                    || response.dragged_by(egui::PointerButton::Middle)
                {
                    let delta = response.drag_delta();
                    if ui.input(|i| i.modifiers.shift) {
                        self.camera.pan(delta.x, delta.y);
                    } else {
                        self.camera.orbit(delta.x, delta.y);
                    }
                }
                if response.hovered() {
                    let scroll = ui.input(|i| i.raw_scroll_delta.y);
                    if scroll.abs() > 0.01 {
                        self.camera.zoom(scroll);
                    }
                }

                // 3D Raycast Hover & Tool Interactions
                self.hovered_face = None;
                if let Some(pointer_pos) = response.hover_pos() {
                    let local = pointer_pos - rect.min;
                    let ray = self
                        .camera
                        .screen_to_ray(Vec2::new(local.x, local.y), viewport_size);

                    if let Some(hit) = self.scene.raycast(&ray) {
                        self.hovered_face = Some((hit.id, hit.face));
                        if response.clicked_by(egui::PointerButton::Primary) {
                            match self.tool {
                                ActiveTool::Select => {
                                    self.scene.selected = Some(hit.id);
                                    if let Some(s) = self.scene.solids.get(hit.id) {
                                        self.status_hint = format!(
                                            "Selecionado: {} · Face {}",
                                            s.name,
                                            hit.face.label()
                                        );
                                    }
                                }
                                ActiveTool::CreateBox => {
                                    // Minecraft/SketchUp Face-Snap placement directly onto clicked face!
                                    let size = Vec3::new(1000.0, 1000.0, 1000.0);
                                    let n = hit.face.normal();
                                    let center = Vec3::new(
                                        snap_mm(hit.hit_point_mm.x + n.x * 500.0, 50.0),
                                        snap_mm((hit.hit_point_mm.y + n.y * 500.0).max(500.0), 50.0),
                                        snap_mm(hit.hit_point_mm.z + n.z * 500.0, 50.0),
                                    );
                                    self.scene.add_solid(CadSolid::new(
                                        format!("Bloco #{}", self.scene.solids.len() + 1),
                                        center,
                                        size,
                                        self.new_box_material,
                                    ));
                                }
                                ActiveTool::PushPull => {
                                    self.scene.selected = Some(hit.id);
                                }
                            }
                        }

                        if self.tool == ActiveTool::PushPull
                            && response.drag_started_by(egui::PointerButton::Primary)
                        {
                            self.scene.push_undo();
                            self.scene.selected = Some(hit.id);
                            self.push_pull_drag = Some((hit.id, hit.face));
                        }
                    } else if response.clicked_by(egui::PointerButton::Primary) {
                        if self.tool == ActiveTool::CreateBox {
                            if let Some(ground_m) = ray.intersect_plane_y(0.0) {
                                let gx = snap_mm(ground_m.x * M_TO_MM, 100.0);
                                let gz = snap_mm(ground_m.z * M_TO_MM, 100.0);
                                self.scene.add_solid(CadSolid::new(
                                    format!("Bloco #{}", self.scene.solids.len() + 1),
                                    Vec3::new(gx, 500.0, gz),
                                    Vec3::new(1200.0, 1000.0, 1200.0),
                                    self.new_box_material,
                                ));
                            }
                        } else if self.tool == ActiveTool::Select {
                            self.scene.selected = None;
                        }
                    }
                }

                // Active Push/Pull Dragging
                if let Some((drag_id, drag_face)) = self.push_pull_drag {
                    if response.dragged_by(egui::PointerButton::Primary) {
                        let d = response.drag_delta();
                        let delta_mm = (-d.y + d.x * 0.5) * 12.0;
                        self.scene.push_pull_face(drag_id, drag_face, delta_mm);
                        if let Some(s) = self.scene.solids.get(drag_id) {
                            self.status_hint = format!(
                                "Push/Pull {} · {:.0} × {:.0} × {:.0} mm",
                                drag_face.label(),
                                s.size_mm.x,
                                s.size_mm.y,
                                s.size_mm.z
                            );
                        }
                    } else {
                        self.push_pull_drag = None;
                    }
                }

                // Tessellate & Submit Native wgpu Paint Callback
                let (opaque, transparent) = build_scene_vertices(
                    &self.scene,
                    self.camera.eye(),
                    if self.tool == ActiveTool::PushPull {
                        self.hovered_face
                    } else {
                        None
                    },
                );
                let callback = Callback::new_paint_callback(
                    rect,
                    ViewportRenderCallback {
                        camera: self.camera,
                        aspect: viewport_size.x / viewport_size.y,
                        sun_elevation_deg: self.sun_elevation_deg,
                        opaque: Arc::new(opaque),
                        transparent: Arc::new(transparent),
                    },
                );
                ui.painter().add(callback);
            });
    }
}

fn main() -> eframe::Result<()> {
    env_logger::init();
    let options = eframe::NativeOptions {
        renderer: eframe::Renderer::Wgpu,
        viewport: egui::ViewportBuilder::default()
            .with_title("ForgeOS Studio — Native 3D CAD (Rust + wgpu)")
            .with_inner_size([1360.0, 840.0])
            .with_min_inner_size([960.0, 600.0]),
        ..Default::default()
    };

    eframe::run_native(
        "ForgeOS Studio",
        options,
        Box::new(|cc| Ok(Box::new(ForgeStudioApp::new(cc)))),
    )
}
