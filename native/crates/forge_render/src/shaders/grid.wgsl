// ForgeOS Native — Infinite Anti-Aliased Architectural Ground Grid (Y = 0)

struct CameraUniform {
    view_proj: mat4x4<f32>,
    eye_pos: vec4<f32>,
    sun_dir: vec4<f32>,
    sky_color: vec4<f32>,
    horizon_color: vec4<f32>,
};

@group(0) @binding(0)
var<uniform> cam: CameraUniform;

struct VertexOut {
    @builtin(position) clip_pos: vec4<f32>,
    @location(0) world_pos: vec3<f32>,
};

@vertex
fn vs_main(@builtin(vertex_index) idx: u32) -> VertexOut {
    var positions = array<vec2<f32>, 6>(
        vec2<f32>(-90.0, -90.0),
        vec2<f32>( 90.0, -90.0),
        vec2<f32>( 90.0,  90.0),
        vec2<f32>(-90.0, -90.0),
        vec2<f32>( 90.0,  90.0),
        vec2<f32>(-90.0,  90.0),
    );
    let p = positions[idx];
    let world = vec3<f32>(p.x, -0.002, p.y);
    var out: VertexOut;
    out.clip_pos = cam.view_proj * vec4<f32>(world, 1.0);
    out.world_pos = world;
    return out;
}

@fragment
fn fs_main(in: VertexOut) -> @location(0) vec4<f32> {
    let coord = in.world_pos.xz;
    let deriv = fwidth(coord);

    // 1m minor grid + 5m major grid
    let minor_grid = abs(fract(coord - 0.5) - 0.5) / max(deriv, vec2<f32>(0.0005));
    let minor_line = 1.0 - min(min(minor_grid.x, minor_grid.y), 1.0);

    let major_coord = coord / 5.0;
    let major_deriv = fwidth(major_coord);
    let major_grid = abs(fract(major_coord - 0.5) - 0.5) / max(major_deriv, vec2<f32>(0.0005));
    let major_line = 1.0 - min(min(major_grid.x, major_grid.y), 1.0);

    // Subtle ground tone
    var color = vec3<f32>(0.84, 0.87, 0.85);
    color = mix(color, vec3<f32>(0.68, 0.72, 0.75), minor_line * 0.35);
    color = mix(color, vec3<f32>(0.48, 0.54, 0.58), major_line * 0.55);

    // Crisp SketchUp-style X (Red) and Z (Blue) origin axes
    let axis_x = 1.0 - clamp(abs(coord.y) / max(deriv.y * 1.6, 0.004), 0.0, 1.0);
    let axis_z = 1.0 - clamp(abs(coord.x) / max(deriv.x * 1.6, 0.004), 0.0, 1.0);
    color = mix(color, vec3<f32>(0.85, 0.22, 0.22), axis_x * 0.85);
    color = mix(color, vec3<f32>(0.18, 0.44, 0.86), axis_z * 0.85);

    // Smooth radial fade into atmospheric horizon
    let dist = length(in.world_pos.xz - cam.eye_pos.xz);
    let fade = 1.0 - smoothstep(14.0, 62.0, dist);
    let final_col = mix(cam.horizon_color.rgb, color, fade);

    return vec4<f32>(final_col, 1.0);
}
