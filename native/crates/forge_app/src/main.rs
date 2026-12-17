//! ForgeOS Studio Desktop v0.2.0 — Native Rust + wgpu (DX12/Vulkan) + egui CAD & ArchViz Studio.
//! - Hardware 32-bit Depth Buffer + 4x MSAA
//! - Real-Time 2048x2048 Directional Sun Shadow Map (9-tap PCF) + Atmospheric Sky Dome
//! - Tools: Select (V), Move (M), Push/Pull Face (P), Draw Wall (W), Draw Slab/Floor (R), Create Block (B)
//! - Architectural Catalog + Native Windows `.GLB` Importer + `.forge.json` Project Save/Open

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::sync::Arc;

use eframe::egui;
use egui_wgpu::{Callback, CallbackResources, CallbackTrait, ScreenDescriptor};
use forge_kernel::{CadScene, CadSolid, CatalogItem, MaterialPreset, ShapeKind, SolidId};
use forge_math::{snap_mm, FaceAxis, OrbitalCamera, M_TO_MM};
use forge_render::{build_scene_geometry, CadGpuRenderer, TessellatedScene};
use glam::{Vec2, Vec3};

const MSAA_SAMPLES: u16 = 4;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum ActiveTool {
    Select,
    Move,
    PushPull,
    DrawWall,
    DrawSlab,
    CreateBox,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum RightTab {
    Properties,
    Catalog,
    Outliner,
}

struct ViewportRenderCallback {
    camera: OrbitalCamera,
    aspect: f32,
    sun_elevation_deg: f32,
    sun_azimuth_deg: f32,
    scene_center_m: Vec3,
    scene_radius_m: f32,
    geom: Arc<TessellatedScene>,
}

impl CallbackTrait for ViewportRenderCallback {
    fn prepare(
        &self,
        device: &wgpu::Device,
        queue: &wgpu::Queue,
        _screen_descriptor: &ScreenDescriptor,
        egui_encoder: &mut wgpu::CommandEncoder,
        resources: &mut CallbackResources,
    ) -> Vec<wgpu::CommandBuffer> {
        if let Some(renderer) = resources.get_mut::<CadGpuRenderer>() {
            renderer.prepare(
                device,
                queue,
                egui_encoder,
                &self.camera,
                self.aspect,
                self.sun_elevation_deg,
                self.sun_azimuth_deg,
                self.scene_center_m,
                self.scene_radius_m,
                &self.geom,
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
    right_tab: RightTab,
    active_material: MaterialPreset,
    wall_height_mm: f32,
    wall_thickness_mm: f32,
    sun_elevation_deg: f32,
    sun_azimuth_deg: f32,
    hovered_face: Option<(SolidId, FaceAxis)>,
    push_pull_drag: Option<(SolidId, FaceAxis)>,
    move_drag_id: Option<SolidId>,
    draw_anchor_mm: Option<Vec3>,
    hover_ground_mm: Option<Vec3>,
    status_hint: String,
}

impl ForgeStudioApp {
    fn new(cc: &eframe::CreationContext<'_>) -> Self {
        if let Some(render_state) = &cc.wgpu_render_state {
            let gpu_renderer = CadGpuRenderer::new(
                &render_state.device,
                render_state.target_format,
                MSAA_SAMPLES as u32,
            );
            render_state
                .renderer
                .write()
                .callback_resources
                .insert(gpu_renderer);
        }

        let mut visuals = egui::Visuals::light();
        visuals.selection.bg_fill = egui::Color32::from_rgb(15, 61, 62);
        visuals.selection.stroke = egui::Stroke::new(1.0, egui::Color32::WHITE);
        visuals.window_rounding = egui::Rounding::same(10.0);
        cc.egui_ctx.set_visuals(visuals);

        let scene = CadScene::new_architectural_pavilion();
        let mut camera = OrbitalCamera::default();
        camera.set_preset_iso(scene.bounds_meters());

        Self {
            scene,
            camera,
            tool: ActiveTool::Select,
            right_tab: RightTab::Properties,
            active_material: MaterialPreset::PlasterWhite,
            wall_height_mm: 2800.0,
            wall_thickness_mm: 180.0,
            sun_elevation_deg: 44.0,
            sun_azimuth_deg: 38.0,
            hovered_face: None,
            push_pull_drag: None,
            move_drag_id: None,
            draw_anchor_mm: None,
            hover_ground_mm: None,
            status_hint: "Botão Direito: Orbitar · Shift+Direito: Pan · Scroll: Zoom · W: Parede · P: Empurrar/Puxar".to_string(),
        }
    }

    fn set_tool(&mut self, next: ActiveTool) {
        self.tool = next;
        self.draw_anchor_mm = None;
        self.push_pull_drag = None;
        self.move_drag_id = None;
    }

    fn open_project_dialog(&mut self) {
        if let Some(path) = rfd::FileDialog::new()
            .add_filter("Projeto ForgeOS", &["json"])
            .pick_file()
        {
            match std::fs::read_to_string(&path).and_then(|s| {
                CadScene::from_json(&s).map_err(|e| std::io::Error::new(std::io::ErrorKind::InvalidData, e))
            }) {
                Ok(loaded) => {
                    self.scene = loaded;
                    self.camera.set_preset_iso(self.scene.bounds_meters());
                    self.status_hint = format!("Projeto aberto: {}", path.display());
                }
                Err(err) => {
                    self.status_hint = format!("Erro ao abrir projeto: {err}");
                }
            }
        }
    }

    fn save_project_dialog(&mut self) {
        if let Some(path) = rfd::FileDialog::new()
            .set_file_name("projeto.forge.json")
            .add_filter("Projeto ForgeOS", &["json"])
            .save_file()
        {
            match self
                .scene
                .to_json()
                .map_err(|e| std::io::Error::new(std::io::ErrorKind::Other, e))
                .and_then(|json| std::fs::write(&path, json))
            {
                Ok(()) => {
                    self.status_hint = format!("Projeto salvo em {}", path.display());
                }
                Err(err) => {
                    self.status_hint = format!("Erro ao salvar: {err}");
                }
            }
        }
    }

    fn import_glb_dialog(&mut self) {
        if let Some(path) = rfd::FileDialog::new()
            .add_filter("Modelo 3D glTF/GLB", &["glb", "gltf"])
            .pick_file()
        {
            let file_label = path
                .file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or("Modelo 3D")
                .to_string();
            match std::fs::read(&path) {
                Ok(bytes) => {
                    let target = Vec3::new(
                        snap_mm(self.camera.target.x * M_TO_MM, 50.0),
                        0.0,
                        snap_mm(self.camera.target.z * M_TO_MM, 50.0),
                    );
                    match self.scene.import_glb_bytes(
                        &file_label,
                        &bytes,
                        target,
                        1800.0,
                        self.active_material,
                    ) {
                        Ok(_) => {
                            self.status_hint = format!("Modelo 3D '{}' importado com sucesso!", file_label);
                        }
                        Err(e) => {
                            self.status_hint = e;
                        }
                    }
                }
                Err(e) => {
                    self.status_hint = format!("Falha ao ler arquivo: {e}");
                }
            }
        }
    }

    fn build_live_ghost(&self) -> Option<CadSolid> {
        let a = self.draw_anchor_mm?;
        let b = self.hover_ground_mm?;
        match self.tool {
            ActiveTool::DrawWall => {
                let delta = Vec3::new(b.x - a.x, 0.0, b.z - a.z);
                let len = delta.length();
                if len < 60.0 {
                    return None;
                }
                let yaw = (-delta.z).atan2(delta.x);
                let mut g = CadSolid::with_shape(
                    "Preview Parede",
                    Vec3::new((a.x + b.x) * 0.5, a.y + self.wall_height_mm * 0.5, (a.z + b.z) * 0.5),
                    Vec3::new(len, self.wall_height_mm, self.wall_thickness_mm),
                    yaw,
                    ShapeKind::Box,
                    self.active_material,
                );
                g.color[3] = 0.48;
                Some(g)
            }
            ActiveTool::DrawSlab => {
                let w = (b.x - a.x).abs();
                let d = (b.z - a.z).abs();
                if w < 60.0 || d < 60.0 {
                    return None;
                }
                let mut g = CadSolid::new_box(
                    "Preview Laje",
                    Vec3::new((a.x + b.x) * 0.5, a.y + 100.0, (a.z + b.z) * 0.5),
                    Vec3::new(w, 200.0, d),
                    self.active_material,
                );
                g.color[3] = 0.48;
                Some(g)
            }
            _ => None,
        }
    }

    fn handle_shortcuts(&mut self, ctx: &egui::Context) {
        if ctx.wants_keyboard_input() {
            return;
        }
        ctx.input(|i| {
            if i.key_pressed(egui::Key::Escape) {
                if self.draw_anchor_mm.is_some() {
                    self.draw_anchor_mm = None;
                    self.status_hint = "Desenho cancelado (Esc)".to_string();
                } else {
                    self.set_tool(ActiveTool::Select);
                }
            }
            if i.modifiers.ctrl && i.key_pressed(egui::Key::Z) && self.scene.undo() {
                self.status_hint = "Desfeito (Ctrl+Z)".to_string();
            }
            if i.modifiers.ctrl && i.key_pressed(egui::Key::Y) && self.scene.redo() {
                self.status_hint = "Refeito (Ctrl+Y)".to_string();
            }
            if i.modifiers.ctrl && i.key_pressed(egui::Key::D) && self.scene.duplicate_selected().is_some() {
                self.status_hint = "Peça duplicada (Ctrl+D)".to_string();
            }
            if (i.key_pressed(egui::Key::Delete) || i.key_pressed(egui::Key::Backspace))
                && self.scene.delete_selected()
            {
                self.status_hint = "Peça removida".to_string();
            }
            if i.key_pressed(egui::Key::V) {
                self.set_tool(ActiveTool::Select);
            }
            if i.key_pressed(egui::Key::M) {
                self.set_tool(ActiveTool::Move);
            }
            if i.key_pressed(egui::Key::P) {
                self.set_tool(ActiveTool::PushPull);
            }
            if i.key_pressed(egui::Key::W) {
                self.set_tool(ActiveTool::DrawWall);
            }
            if i.key_pressed(egui::Key::R) {
                self.set_tool(ActiveTool::DrawSlab);
            }
            if i.key_pressed(egui::Key::B) {
                self.set_tool(ActiveTool::CreateBox);
            }
            if i.key_pressed(egui::Key::F) {
                self.camera.fit_bounds(self.scene.bounds_meters());
                self.status_hint = "Câmera enquadrada 100% na cena (F)".to_string();
            }
        });
    }
}

impl eframe::App for ForgeStudioApp {
    fn update(&mut self, ctx: &egui::Context, _frame: &mut eframe::Frame) {
        self.handle_shortcuts(ctx);

        // 1. Clean Top Header Bar
        egui::TopBottomPanel::top("forge_topbar")
            .exact_height(46.0)
            .show(ctx, |ui| {
                ui.horizontal_centered(|ui| {
                    ui.strong(
                        egui::RichText::new("ForgeOS Studio")
                            .size(15.5)
                            .color(egui::Color32::from_rgb(15, 61, 62)),
                    );
                    ui.label(
                        egui::RichText::new("v0.2 Native · wgpu DX12/Vulkan · PCF Shadows")
                            .size(10.5)
                            .color(egui::Color32::from_gray(110)),
                    );
                    ui.separator();

                    egui::ComboBox::from_id_salt("preset_scene")
                        .selected_text("Projetos Prontos")
                        .show_ui(ui, |ui| {
                            if ui.button("Mansão Contemporânea (2 Pav. + Piscina)").clicked() {
                                self.scene = CadScene::new_architectural_pavilion();
                                self.camera.set_preset_iso(self.scene.bounds_meters());
                                ui.close_menu();
                            }
                            if ui.button("Casa Térrea (Telhado 2 Águas + Varanda)").clicked() {
                                self.scene = CadScene::new_gable_cottage();
                                self.camera.set_preset_iso(self.scene.bounds_meters());
                                ui.close_menu();
                            }
                            if ui.button("Terreno Livre (Começar do Zero)").clicked() {
                                self.scene = CadScene::new_empty();
                                self.camera.set_preset_iso(self.scene.bounds_meters());
                                ui.close_menu();
                            }
                        });

                    if ui.button("Abrir...").clicked() {
                        self.open_project_dialog();
                    }
                    if ui.button("Salvar...").clicked() {
                        self.save_project_dialog();
                    }
                    if ui.button("Importar .GLB").clicked() {
                        self.import_glb_dialog();
                    }

                    ui.separator();
                    if ui.button("↩").on_hover_text("Desfazer (Ctrl+Z)").clicked() {
                        self.scene.undo();
                    }
                    if ui.button("↪").on_hover_text("Refazer (Ctrl+Y)").clicked() {
                        self.scene.redo();
                    }

                    ui.separator();
                    let bounds = self.scene.bounds_meters();
                    if ui.button("Iso").clicked() {
                        self.camera.set_preset_iso(bounds);
                    }
                    if ui.button("Frente").clicked() {
                        self.camera.set_preset_front(bounds);
                    }
                    if ui.button("Topo").clicked() {
                        self.camera.set_preset_top(bounds);
                    }
                    if ui.button("Lateral").clicked() {
                        self.camera.set_preset_right(bounds);
                    }

                    ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                        ui.add(
                            egui::Slider::new(&mut self.sun_azimuth_deg, -180.0..=180.0)
                                .text("Giro Sol")
                                .max_decimals(0),
                        );
                        ui.add(
                            egui::Slider::new(&mut self.sun_elevation_deg, 10.0..=82.0)
                                .text("Altura Sol")
                                .max_decimals(0),
                        );
                    });
                });
            });

        // 2. Clean Left Tool Rail
        egui::SidePanel::left("forge_tools")
            .resizable(false)
            .exact_width(156.0)
            .show(ctx, |ui| {
                ui.add_space(8.0);
                ui.label(egui::RichText::new("MODELAR").size(10.0).strong().color(egui::Color32::GRAY));
                ui.add_space(4.0);

                for (t, label) in [
                    (ActiveTool::Select, "Selecionar (V)"),
                    (ActiveTool::Move, "Mover Peça (M)"),
                    (ActiveTool::PushPull, "Empurrar/Puxar (P)"),
                    (ActiveTool::DrawWall, "Desenhar Parede (W)"),
                    (ActiveTool::DrawSlab, "Desenhar Piso/Laje (R)"),
                    (ActiveTool::CreateBox, "Colar Bloco (B)"),
                ] {
                    if ui.selectable_label(self.tool == t, label).clicked() {
                        self.set_tool(t);
                    }
                }

                if self.tool == ActiveTool::DrawWall {
                    ui.add_space(8.0);
                    ui.separator();
                    ui.label(egui::RichText::new("PAREDE NOVA").size(10.0).strong().color(egui::Color32::GRAY));
                    ui.horizontal(|ui| {
                        ui.label("Altura:");
                        ui.add(egui::DragValue::new(&mut self.wall_height_mm).speed(50.0).range(400.0..=9000.0).suffix(" mm"));
                    });
                    ui.horizontal(|ui| {
                        ui.label("Espess.:");
                        ui.add(egui::DragValue::new(&mut self.wall_thickness_mm).speed(10.0).range(60.0..=800.0).suffix(" mm"));
                    });
                }

                if matches!(self.tool, ActiveTool::DrawWall | ActiveTool::DrawSlab | ActiveTool::CreateBox) {
                    ui.add_space(8.0);
                    ui.separator();
                    ui.label(egui::RichText::new("MATERIAL ATIVO").size(10.0).strong().color(egui::Color32::GRAY));
                    for preset in MaterialPreset::ALL {
                        if ui
                            .selectable_label(self.active_material == preset, preset.label())
                            .clicked()
                        {
                            self.active_material = preset;
                        }
                    }
                }

                ui.add_space(10.0);
                ui.separator();
                ui.add_space(4.0);
                if ui.button("Duplicar (Ctrl+D)").clicked() {
                    self.scene.duplicate_selected();
                }
                if ui.button("Excluir (Delete)").clicked() {
                    self.scene.delete_selected();
                }
            });

        // 3. Clean Right Panel (3 Simple Tabs: Propriedades | Catálogo | Peças)
        egui::SidePanel::right("forge_inspector")
            .resizable(true)
            .default_width(268.0)
            .min_width(235.0)
            .show(ctx, |ui| {
                ui.add_space(6.0);
                ui.horizontal(|ui| {
                    ui.selectable_value(&mut self.right_tab, RightTab::Properties, "Design");
                    ui.selectable_value(&mut self.right_tab, RightTab::Catalog, "Catálogo");
                    ui.selectable_value(
                        &mut self.right_tab,
                        RightTab::Outliner,
                        format!("Peças ({})", self.scene.solids.len()),
                    );
                });
                ui.separator();

                match self.right_tab {
                    RightTab::Properties => {
                        if let Some(sel_id) = self.scene.selected {
                            if let Some(solid) = self.scene.solids.get_mut(sel_id) {
                                ui.label(egui::RichText::new("Nome da Peça").size(11.0).strong());
                                ui.text_edit_singleline(&mut solid.name);

                                ui.add_space(8.0);
                                ui.label(egui::RichText::new("Tamanho (mm)").size(11.0).strong());
                                ui.horizontal(|ui| {
                                    ui.label("L");
                                    ui.add(egui::DragValue::new(&mut solid.size_mm.x).speed(25.0).range(20.0..=50000.0));
                                    ui.label("H");
                                    ui.add(egui::DragValue::new(&mut solid.size_mm.y).speed(25.0).range(20.0..=50000.0));
                                    ui.label("P");
                                    ui.add(egui::DragValue::new(&mut solid.size_mm.z).speed(25.0).range(20.0..=50000.0));
                                });

                                ui.add_space(8.0);
                                egui::CollapsingHeader::new("Posição & Giro")
                                    .default_open(false)
                                    .show(ui, |ui| {
                                        ui.horizontal(|ui| {
                                            ui.label("X");
                                            ui.add(egui::DragValue::new(&mut solid.center_mm.x).speed(25.0));
                                            ui.label("Y");
                                            ui.add(egui::DragValue::new(&mut solid.center_mm.y).speed(25.0));
                                            ui.label("Z");
                                            ui.add(egui::DragValue::new(&mut solid.center_mm.z).speed(25.0));
                                        });
                                        let mut deg = solid.yaw_rad.to_degrees();
                                        ui.horizontal(|ui| {
                                            ui.label("Giro (°):");
                                            if ui.add(egui::DragValue::new(&mut deg).speed(5.0)).changed() {
                                                solid.yaw_rad = deg.to_radians();
                                            }
                                            if ui.button("+90°").clicked() {
                                                solid.yaw_rad += std::f32::consts::FRAC_PI_2;
                                            }
                                        });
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
                            ui.add_space(12.0);
                            ui.label(
                                egui::RichText::new(
                                    "Clique em qualquer peça no 3D para editar dimensões e material, ou abra a aba 'Catálogo' para inserir portas, janelas, móveis e telhados.",
                                )
                                .size(12.0)
                                .color(egui::Color32::GRAY),
                            );
                        }
                    }
                    RightTab::Catalog => {
                        ui.label(
                            egui::RichText::new("Clique para inserir no centro da cena:")
                                .size(11.0)
                                .color(egui::Color32::GRAY),
                        );
                        ui.add_space(6.0);
                        for item in CatalogItem::ALL {
                            if ui
                                .add_sized([ui.available_width(), 30.0], egui::Button::new(item.label()))
                                .clicked()
                            {
                                let pos = Vec3::new(
                                    snap_mm(self.camera.target.x * M_TO_MM, 100.0),
                                    0.0,
                                    snap_mm(self.camera.target.z * M_TO_MM, 100.0),
                                );
                                self.scene.spawn_catalog(item, pos);
                                self.status_hint = format!("Inserido: {} (use M para mover)", item.label());
                            }
                            ui.add_space(3.0);
                        }
                        ui.add_space(10.0);
                        ui.separator();
                        if ui
                            .add_sized(
                                [ui.available_width(), 32.0],
                                egui::Button::new("Importar Modelo 3D (.GLB / .GLTF)"),
                            )
                            .clicked()
                        {
                            self.import_glb_dialog();
                        }
                    }
                    RightTab::Outliner => {
                        if ui.button("Limpar Cena Inteira").clicked() {
                            self.scene.push_undo();
                            self.scene.solids.clear();
                            self.scene.selected = None;
                        }
                        ui.add_space(4.0);
                        egui::ScrollArea::vertical().show(ui, |ui| {
                            let items: Vec<(SolidId, String)> = self
                                .scene
                                .solids
                                .iter()
                                .map(|(id, s)| (id, s.name.clone()))
                                .collect();
                            for (id, name) in items {
                                if ui
                                    .selectable_label(self.scene.selected == Some(id), name)
                                    .clicked()
                                {
                                    self.scene.selected = Some(id);
                                }
                            }
                        });
                    }
                }
            });

        // 4. Minimal Status Footer
        egui::TopBottomPanel::bottom("forge_status")
            .exact_height(26.0)
            .show(ctx, |ui| {
                ui.horizontal_centered(|ui| {
                    ui.label(
                        egui::RichText::new(&self.status_hint)
                            .size(11.0)
                            .color(egui::Color32::from_gray(85)),
                    );
                    ui.with_layout(egui::Layout::right_to_left(egui::Align::Center), |ui| {
                        ui.label(
                            egui::RichText::new(format!("Peças: {} · MSAA 4x · Sombras PCF 2048", self.scene.solids.len()))
                                .size(11.0)
                                .strong(),
                        );
                    });
                });
            });

        // 5. Native 3D wgpu Viewport
        egui::CentralPanel::default()
            .frame(egui::Frame::none())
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

                // 3D Raycast & Ground Intersection
                self.hovered_face = None;
                self.hover_ground_mm = None;
                if let Some(pointer_pos) = response.hover_pos() {
                    let local = pointer_pos - rect.min;
                    let ray = self
                        .camera
                        .screen_to_ray(Vec2::new(local.x, local.y), viewport_size);

                    let ground_pt = ray.intersect_plane_y(0.0).map(|gm| {
                        Vec3::new(
                            snap_mm(gm.x * M_TO_MM, 50.0),
                            0.0,
                            snap_mm(gm.z * M_TO_MM, 50.0),
                        )
                    });
                    self.hover_ground_mm = ground_pt;

                    if matches!(self.tool, ActiveTool::DrawWall | ActiveTool::DrawSlab) {
                        if let Some(gpt) = ground_pt {
                            if let Some(anchor) = self.draw_anchor_mm {
                                let len_m = (gpt - anchor).length() * 0.001;
                                self.status_hint = format!(
                                    "Comprimento: {:.2} m — clique para confirmar · Esc encerra",
                                    len_m
                                );
                            }
                            if response.clicked_by(egui::PointerButton::Primary) {
                                if let Some(anchor) = self.draw_anchor_mm {
                                    if self.tool == ActiveTool::DrawWall {
                                        if self
                                            .scene
                                            .add_wall_between(
                                                anchor,
                                                gpt,
                                                self.wall_height_mm,
                                                self.wall_thickness_mm,
                                                self.active_material,
                                            )
                                            .is_some()
                                        {
                                            // Chain walls continuously like SketchUp / Sweet Home 3D!
                                            self.draw_anchor_mm = Some(gpt);
                                        }
                                    } else if self
                                        .scene
                                        .add_slab_between(anchor, gpt, 200.0, self.active_material)
                                        .is_some()
                                    {
                                        self.draw_anchor_mm = None;
                                    }
                                } else {
                                    self.draw_anchor_mm = Some(gpt);
                                    self.status_hint =
                                        "Ponto inicial marcado! Mova o mouse e clique no ponto final.".to_string();
                                }
                            }
                        }
                    } else if let Some(hit) = self.scene.raycast(&ray) {
                        self.hovered_face = Some((hit.id, hit.face));
                        if response.clicked_by(egui::PointerButton::Primary) {
                            match self.tool {
                                ActiveTool::Select | ActiveTool::Move | ActiveTool::PushPull => {
                                    self.scene.selected = Some(hit.id);
                                    if let Some(s) = self.scene.solids.get(hit.id) {
                                        self.status_hint = format!(
                                            "Selecionado: {} ({:.0}×{:.0}×{:.0} mm)",
                                            s.name, s.size_mm.x, s.size_mm.y, s.size_mm.z
                                        );
                                    }
                                }
                                ActiveTool::CreateBox => {
                                    let size = Vec3::new(1000.0, 1000.0, 1000.0);
                                    let rot_yaw = self
                                        .scene
                                        .solids
                                        .get(hit.id)
                                        .map(|s| s.yaw_rad)
                                        .unwrap_or(0.0);
                                    let n = hit.face.world_normal(rot_yaw);
                                    let center = Vec3::new(
                                        snap_mm(hit.hit_point_mm.x + n.x * 500.0, 50.0),
                                        snap_mm((hit.hit_point_mm.y + n.y * 500.0).max(500.0), 50.0),
                                        snap_mm(hit.hit_point_mm.z + n.z * 500.0, 50.0),
                                    );
                                    self.scene.add_solid(CadSolid::new_box(
                                        format!("Bloco #{}", self.scene.solids.len() + 1),
                                        center,
                                        size,
                                        self.active_material,
                                    ));
                                }
                                _ => {}
                            }
                        }

                        if self.tool == ActiveTool::PushPull
                            && response.drag_started_by(egui::PointerButton::Primary)
                        {
                            self.scene.push_undo();
                            self.scene.selected = Some(hit.id);
                            self.push_pull_drag = Some((hit.id, hit.face));
                        } else if self.tool == ActiveTool::Move
                            && response.drag_started_by(egui::PointerButton::Primary)
                        {
                            self.scene.push_undo();
                            self.scene.selected = Some(hit.id);
                            self.move_drag_id = Some(hit.id);
                        }
                    } else if response.clicked_by(egui::PointerButton::Primary) {
                        if self.tool == ActiveTool::CreateBox {
                            if let Some(gpt) = ground_pt {
                                self.scene.add_solid(CadSolid::new_box(
                                    format!("Bloco #{}", self.scene.solids.len() + 1),
                                    Vec3::new(gpt.x, 500.0, gpt.z),
                                    Vec3::new(1000.0, 1000.0, 1000.0),
                                    self.active_material,
                                ));
                            }
                        } else if self.tool == ActiveTool::Select {
                            self.scene.selected = None;
                        }
                    }
                }

                // Active Face Push/Pull Dragging
                if let Some((drag_id, drag_face)) = self.push_pull_drag {
                    if response.dragged_by(egui::PointerButton::Primary) {
                        let d = response.drag_delta();
                        let delta_mm = (-d.y + d.x * 0.45) * 12.0;
                        self.scene.push_pull_face(drag_id, drag_face, delta_mm);
                        if let Some(s) = self.scene.solids.get(drag_id) {
                            self.status_hint = format!(
                                "Push/Pull {} → {:.0} × {:.0} × {:.0} mm",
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

                // Active Direct Move Dragging (Horizontal XZ or Alt = Vertical Y)
                if let Some(move_id) = self.move_drag_id {
                    if response.dragged_by(egui::PointerButton::Primary) {
                        let alt_vertical = ui.input(|i| i.modifiers.alt);
                        if alt_vertical {
                            let dy = -response.drag_delta().y * 10.0;
                            if let Some(s) = self.scene.solids.get_mut(move_id) {
                                s.center_mm.y = (s.center_mm.y + dy).max(s.size_mm.y * 0.5);
                            }
                        } else if let Some(gpt) = self.hover_ground_mm {
                            if let Some(s) = self.scene.solids.get_mut(move_id) {
                                s.center_mm.x = gpt.x;
                                s.center_mm.z = gpt.z;
                            }
                        }
                    } else {
                        self.move_drag_id = None;
                    }
                }

                let ghost = self.build_live_ghost();
                let geom = build_scene_geometry(
                    &self.scene,
                    self.camera.eye(),
                    if self.tool == ActiveTool::PushPull {
                        self.hovered_face
                    } else {
                        None
                    },
                    ghost.as_ref(),
                );
                let bounds = self.scene.bounds_meters();
                let callback = Callback::new_paint_callback(
                    rect,
                    ViewportRenderCallback {
                        camera: self.camera,
                        aspect: viewport_size.x / viewport_size.y,
                        sun_elevation_deg: self.sun_elevation_deg,
                        sun_azimuth_deg: self.sun_azimuth_deg,
                        scene_center_m: bounds.center(),
                        scene_radius_m: (bounds.size().length() * 0.55).max(10.0),
                        geom: Arc::new(geom),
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
        depth_buffer: 32,
        multisampling: MSAA_SAMPLES,
        viewport: egui::ViewportBuilder::default()
            .with_title("ForgeOS Studio v0.2 — Native 3D CAD & ArchViz (Rust + wgpu)")
            .with_inner_size([1400.0, 860.0])
            .with_min_inner_size([1000.0, 640.0]),
        ..Default::default()
    };

    eframe::run_native(
        "ForgeOS Studio",
        options,
        Box::new(|cc| Ok(Box::new(ForgeStudioApp::new(cc)))),
    )
}
