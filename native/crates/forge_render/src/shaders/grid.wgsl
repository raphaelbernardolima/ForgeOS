// ForgeOS Native — Infinite Shadow-Receiving Architectural Ground & Grid (Y = 0)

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
@group(0) @binding(1)
var shadow_tex: texture_depth_2d;
@group(0) @binding(2)
var shadow_sampler: sampler_comparison;

struct VertexOut {
    @builtin(position) clip_pos: vec4<f32>,
    @location(0) world_pos: vec3<f32>,
};

@vertex
fn vs_main(@builtin(vertex_index) idx: u32) -> VertexOut {
    var positions = array<vec2<f32>, 6>(
        vec2<f32>(-120.0, -120.0),
        vec2<f32>( 120.0, -120.0),
        vec2<f32>( 120.0,  120.0),
        vec2<f32>(-120.0, -120.0),
        vec2<f32>( 120.0,  120.0),
        vec2<f32>(-120.0,  120.0),
    );
    let p = positions[idx];
    let world = vec3<f32>(p.x, 0.0, p.y);
    var out: VertexOut;
    out.clip_pos = scene.view_proj * vec4<f32>(world, 1.0);
    out.world_pos = world;
    return out;
}

fn sample_sun_shadow(world_pos: vec3<f32>) -> f32 {
    let lp = scene.sun_view_proj * vec4<f32>(world_pos, 1.0);
    let ndc = lp.xyz / lp.w;
    let uv = vec2<f32>(ndc.x * 0.5 + 0.5, -ndc.y * 0.5 + 0.5);
    if (uv.x < 0.002 || uv.x > 0.998 || uv.y < 0.002 || uv.y > 0.998 || ndc.z < 0.0 || ndc.z > 1.0) {
        return 1.0;
    }
    let texel = 1.0 / 2048.0;
    let ref_z = ndc.z - 0.0012;
    var sum = 0.0;
    sum += textureSampleCompareLevel(shadow_tex, shadow_sampler, uv + vec2<f32>(-texel, -texel), ref_z);
    sum += textureSampleCompareLevel(shadow_tex, shadow_sampler, uv + vec2<f32>(   0.0, -texel), ref_z);
    sum += textureSampleCompareLevel(shadow_tex, shadow_sampler, uv + vec2<f32>( texel, -texel), ref_z);
    sum += textureSampleCompareLevel(shadow_tex, shadow_sampler, uv + vec2<f32>(-texel,    0.0), ref_z);
    sum += textureSampleCompareLevel(shadow_tex, shadow_sampler, uv, ref_z);
    sum += textureSampleCompareLevel(shadow_tex, shadow_sampler, uv + vec2<f32>( texel,    0.0), ref_z);
    sum += textureSampleCompareLevel(shadow_tex, shadow_sampler, uv + vec2<f32>(-texel,  texel), ref_z);
    sum += textureSampleCompareLevel(shadow_tex, shadow_sampler, uv + vec2<f32>(   0.0,  texel), ref_z);
    sum += textureSampleCompareLevel(shadow_tex, shadow_sampler, uv + vec2<f32>( texel,  texel), ref_z);
    return sum / 9.0;
}

@fragment
fn fs_main(in: VertexOut) -> @location(0) vec4<f32> {
    let coord = in.world_pos.xz;
    let deriv = fwidth(coord);
    let is_night = scene.lighting_mood.x > 1.5;

    let minor_grid = abs(fract(coord - 0.5) - 0.5) / max(deriv, vec2<f32>(0.0005));
    let minor_line = 1.0 - min(min(minor_grid.x, minor_grid.y), 1.0);

    let major_coord = coord / 5.0;
    let major_deriv = fwidth(major_coord);
    let major_grid = abs(fract(major_coord - 0.5) - 0.5) / max(major_deriv, vec2<f32>(0.0005));
    let major_line = 1.0 - min(min(major_grid.x, major_grid.y), 1.0);

    let shadow = mix(0.56, 1.0, sample_sun_shadow(in.world_pos));
    let base_ground = select(vec3<f32>(0.83, 0.86, 0.83), vec3<f32>(0.08, 0.11, 0.16), is_night);
    var color = base_ground * shadow;
    let grid_col = select(vec3<f32>(0.55, 0.60, 0.65), vec3<f32>(0.22, 0.28, 0.36), is_night);
    color = mix(color, grid_col * shadow, minor_line * 0.26 + major_line * 0.40);

    // Warm indoor/garden light spill on the ground at night
    for (var i = 0u; i < 4u; i = i + 1u) {
        let lp = scene.point_lights[i];
        if (lp.w > 0.01) {
            let d = length(lp.xyz - in.world_pos);
            let atten = lp.w / (1.0 + 0.16 * d + 0.08 * d * d);
            color += vec3<f32>(1.0, 0.80, 0.52) * atten * 0.35;
        }
    }

    // Crisp X (Red) and Z (Blue) origin axes
    let axis_x = 1.0 - clamp(abs(coord.y) / max(deriv.y * 1.5, 0.004), 0.0, 1.0);
    let axis_z = 1.0 - clamp(abs(coord.x) / max(deriv.x * 1.5, 0.004), 0.0, 1.0);
    color = mix(color, vec3<f32>(0.82, 0.22, 0.22), axis_x * 0.72);
    color = mix(color, vec3<f32>(0.18, 0.44, 0.84), axis_z * 0.72);

    let dist = length(in.world_pos.xz - scene.eye_pos.xz);
    let fade = 1.0 - smoothstep(18.0, 82.0, dist);
    let final_col = mix(scene.sky_horizon.rgb, color, fade);

    return vec4<f32>(final_col, 1.0);
}
