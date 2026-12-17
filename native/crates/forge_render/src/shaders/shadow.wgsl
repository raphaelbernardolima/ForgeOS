// ForgeOS Native — Directional Sun Shadow Map Depth Pass (2048x2048 Depth32Float)

struct SceneUniform {
    view_proj: mat4x4<f32>,
    inv_view_proj: mat4x4<f32>,
    sun_view_proj: mat4x4<f32>,
    eye_pos: vec4<f32>,
    sun_dir: vec4<f32>,
    sky_zenith: vec4<f32>,
    sky_horizon: vec4<f32>,
    lighting_mood: vec4<f32>,
    point_lights: array<vec4<f32>, 4>,
};

@group(0) @binding(0)
var<uniform> scene: SceneUniform;

struct VertexIn {
    @location(0) position: vec3<f32>,
    @location(1) normal: vec3<f32>,
    @location(2) color: vec4<f32>,
    @location(3) pbr: vec4<f32>,
};

@vertex
fn vs_shadow(in: VertexIn) -> @builtin(position) vec4<f32> {
    return scene.sun_view_proj * vec4<f32>(in.position, 1.0);
}
