// ForgeOS Native — ArchViz PBR + 9-Tap PCF Soft Shadows + 4x Warm Point Lights (2700K) + Triplanar Materials + ACES

struct SceneUniform {
    view_proj: mat4x4<f32>,
    inv_view_proj: mat4x4<f32>,
    sun_view_proj: mat4x4<f32>,
    eye_pos: vec4<f32>,
    sun_dir: vec4<f32>,
    sky_zenith: vec4<f32>,
    sky_horizon: vec4<f32>,
    lighting_mood: vec4<f32>, // x: 0=Day, 1=Sunset, 2=Night, y: ambient_scale
    point_lights: array<vec4<f32>, 4>,
};

@group(0) @binding(0)
var<uniform> scene: SceneUniform;
@group(0) @binding(1)
var shadow_tex: texture_depth_2d;
@group(0) @binding(2)
var shadow_sampler: sampler_comparison;

struct VertexIn {
    @location(0) position: vec3<f32>,
    @location(1) normal: vec3<f32>,
    @location(2) color: vec4<f32>,
    @location(3) pbr: vec4<f32>,
};

struct VertexOut {
    @builtin(position) clip_pos: vec4<f32>,
    @location(0) world_pos: vec3<f32>,
    @location(1) world_normal: vec3<f32>,
    @location(2) color: vec4<f32>,
    @location(3) pbr: vec4<f32>,
};

@vertex
fn vs_main(in: VertexIn) -> VertexOut {
    var out: VertexOut;
    out.clip_pos = scene.view_proj * vec4<f32>(in.position, 1.0);
    out.world_pos = in.position;
    out.world_normal = normalize(in.normal);
    out.color = in.color;
    out.pbr = in.pbr;
    return out;
}

@fragment
fn fs_edge(in: VertexOut) -> @location(0) vec4<f32> {
    let dist = length(scene.eye_pos.xyz - in.world_pos);
    let fade = 1.0 - smoothstep(24.0, 85.0, dist);
    return vec4<f32>(in.color.rgb, in.color.a * fade);
}

fn hash3(p: vec3<f32>) -> f32 {
    let q = fract(p * vec3<f32>(0.1031, 0.1030, 0.0973));
    let r = q + dot(q, q.yxz + 33.33);
    return fract((r.x + r.y) * r.z);
}

fn value_noise(p: vec3<f32>) -> f32 {
    let i = floor(p);
    let f = fract(p);
    let u = f * f * (3.0 - 2.0 * f);
    let n000 = hash3(i + vec3<f32>(0.0, 0.0, 0.0));
    let n100 = hash3(i + vec3<f32>(1.0, 0.0, 0.0));
    let n010 = hash3(i + vec3<f32>(0.0, 1.0, 0.0));
    let n110 = hash3(i + vec3<f32>(1.0, 1.0, 0.0));
    let n001 = hash3(i + vec3<f32>(0.0, 0.0, 1.0));
    let n101 = hash3(i + vec3<f32>(1.0, 0.0, 1.0));
    let n011 = hash3(i + vec3<f32>(0.0, 1.0, 1.0));
    let n111 = hash3(i + vec3<f32>(1.0, 1.0, 1.0));
    let nx00 = mix(n000, n100, u.x);
    let nx10 = mix(n010, n110, u.x);
    let nx01 = mix(n001, n101, u.x);
    let nx11 = mix(n011, n111, u.x);
    let nxy0 = mix(nx00, nx10, u.y);
    let nxy1 = mix(nx01, nx11, u.y);
    return mix(nxy0, nxy1, u.z);
}

fn procedural_albedo(base: vec3<f32>, pos: vec3<f32>, mat_id: f32) -> vec3<f32> {
    if (abs(mat_id - 1.0) < 0.4) {
        let grain = (value_noise(pos * 18.0) - 0.5) * 0.07 + (value_noise(pos * 3.5) - 0.5) * 0.05;
        let seam_y = smoothstep(0.018, 0.0, abs(fract(pos.y / 1.2) - 0.5));
        let seam_x = smoothstep(0.012, 0.0, abs(fract((pos.x + pos.z) / 2.4) - 0.5));
        return (base + grain) * (1.0 - max(seam_y, seam_x) * 0.14);
    }
    if (abs(mat_id - 2.0) < 0.4) {
        let stucco = (value_noise(pos * 32.0) - 0.5) * 0.035;
        return base + stucco;
    }
    if (abs(mat_id - 3.0) < 0.4) {
        let coord = pos.x * 2.2 + pos.y * 0.8 + pos.z * 2.2;
        let warp = value_noise(pos * vec3<f32>(3.0, 9.0, 3.0)) * 2.4;
        let ring = sin((coord + warp) * 16.0) * 0.5 + 0.5;
        let plank = smoothstep(0.025, 0.0, abs(fract((pos.x + pos.z) * 5.0) - 0.5));
        let wood = mix(base * 0.82, base * 1.14, ring);
        return wood * (1.0 - plank * 0.22);
    }
    if (abs(mat_id - 5.0) < 0.4) {
        let vein = sin(pos.x * 3.5 + pos.z * 2.2 + value_noise(pos * 4.5) * 3.2) * 0.5 + 0.5;
        let tile_x = smoothstep(0.012, 0.0, abs(fract(pos.x / 1.2) - 0.5));
        let tile_z = smoothstep(0.012, 0.0, abs(fract(pos.z / 1.2) - 0.5));
        let stone = mix(base * 0.93, base * 1.05, vein);
        return stone * (1.0 - max(tile_x, tile_z) * 0.12);
    }
    if (abs(mat_id - 6.0) < 0.4) {
        let wave = sin((pos.x + pos.z) * 26.0) * 0.08;
        let row = smoothstep(0.03, 0.0, abs(fract(pos.y * 2.8) - 0.5));
        return (base + wave) * (1.0 - row * 0.18);
    }
    if (abs(mat_id - 8.0) < 0.4) {
        let macro_patch = value_noise(pos * 1.4);
        let blades = value_noise(pos * 28.0);
        return mix(base * 0.84, base * 1.22, macro_patch * 0.6 + blades * 0.4);
    }
    if (abs(mat_id - 10.0) < 0.4) {
        let w1 = sin(pos.x * 7.0 + cos(pos.z * 6.0)) * 0.5 + 0.5;
        let w2 = cos(pos.z * 8.5 - pos.x * 5.0) * 0.5 + 0.5;
        let caustic = pow(w1 * w2, 2.2);
        return base + vec3<f32>(0.10, 0.24, 0.26) * caustic;
    }
    return base;
}

fn sample_sun_shadow(world_pos: vec3<f32>, normal: vec3<f32>, sun_dir: vec3<f32>) -> f32 {
    let ndotl = max(dot(normal, sun_dir), 0.0);
    let bias_pos = world_pos + normal * 0.018;
    let lp = scene.sun_view_proj * vec4<f32>(bias_pos, 1.0);
    let ndc = lp.xyz / lp.w;
    let uv = vec2<f32>(ndc.x * 0.5 + 0.5, -ndc.y * 0.5 + 0.5);
    if (uv.x < 0.002 || uv.x > 0.998 || uv.y < 0.002 || uv.y > 0.998 || ndc.z < 0.0 || ndc.z > 1.0) {
        return 1.0;
    }
    let texel = 1.0 / 2048.0;
    let ref_z = ndc.z - mix(0.0022, 0.0007, ndotl);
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

fn aces_filmic(x: vec3<f32>) -> vec3<f32> {
    let a = 2.51;
    let b = 0.03;
    let c = 2.43;
    let d = 0.59;
    let e = 0.14;
    return clamp((x * (a * x + b)) / (x * (c * x + d) + e), vec3<f32>(0.0), vec3<f32>(1.0));
}

@fragment
fn fs_main(in: VertexOut) -> @location(0) vec4<f32> {
    let N = normalize(in.world_normal);
    let V = normalize(scene.eye_pos.xyz - in.world_pos);
    let L = normalize(scene.sun_dir.xyz);
    let H = normalize(L + V);

    let roughness = clamp(in.pbr.x, 0.03, 1.0);
    let metallic = clamp(in.pbr.y, 0.0, 1.0);
    let state = in.pbr.z;
    let mat_id = in.pbr.w;
    let is_night = scene.lighting_mood.x > 1.5;

    let albedo = procedural_albedo(in.color.rgb, in.world_pos, mat_id);
    let alpha = in.color.a;

    // 1. Directional Sun / Moon + 2048x2048 9-Tap PCF Shadows
    let ndotl = max(dot(N, L), 0.0);
    let shadow = sample_sun_shadow(in.world_pos, N, L);
    let sun_tint = select(vec3<f32>(1.0, 0.96, 0.88), vec3<f32>(0.55, 0.68, 0.92), is_night);
    let sun_radiance = sun_tint * scene.sun_dir.w * shadow;

    let shininess = mix(220.0, 6.0, roughness * roughness);
    let ndoth = max(dot(N, H), 0.0);
    let spec_strength = mix(0.06, 0.95, metallic) + (1.0 - roughness) * 0.55;
    let spec = pow(ndoth, shininess) * spec_strength * ndotl;

    // 2. Sky / Warm Ground Hemisphere Bounce
    let hemi_t = N.y * 0.5 + 0.5;
    let ground_bounce = select(vec3<f32>(0.48, 0.44, 0.39), vec3<f32>(0.06, 0.08, 0.12), is_night);
    let sky_fill = scene.sky_zenith.rgb * 0.72;
    let ambient = mix(ground_bounce, sky_fill, hemi_t) * scene.lighting_mood.y;

    // 3. Warm Architectural Point Lights (2700K interior & facade glow!)
    var point_accum = vec3<f32>(0.0);
    for (var i = 0u; i < 4u; i = i + 1u) {
        let lp = scene.point_lights[i];
        if (lp.w > 0.01) {
            let to_l = lp.xyz - in.world_pos;
            let dist_l = length(to_l);
            let dir_l = to_l / max(dist_l, 0.001);
            let atten = lp.w / (1.0 + 0.14 * dist_l + 0.07 * dist_l * dist_l);
            let ndl_p = max(dot(N, dir_l), 0.18);
            point_accum += vec3<f32>(1.0, 0.78, 0.46) * (atten * ndl_p);
        }
    }

    // 4. Ground & Crevice Contact AO + Fresnel Sky Reflection
    let ground_ao = mix(0.72, 1.0, smoothstep(0.0, 0.48, in.world_pos.y));
    let fresnel = pow(1.0 - max(dot(N, V), 0.0), 4.0);
    let refl_dir = reflect(-V, N);
    let env_color = mix(scene.sky_horizon.rgb, scene.sky_zenith.rgb, clamp(refl_dir.y, 0.0, 1.0));
    let env_refl = env_color * (fresnel * (1.0 - roughness) * 1.15);

    let diffuse = albedo * (1.0 - metallic * 0.68) * (ndotl * sun_radiance + ambient + point_accum);
    var lit = (diffuse + spec * sun_radiance + env_refl) * ground_ao;

    if (state > 1.5) {
        lit = mix(lit, vec3<f32>(0.08, 0.58, 0.60), 0.28);
    } else if (state > 0.5) {
        lit = mix(lit, vec3<f32>(0.06, 0.38, 0.40), 0.15);
    }

    let dist = length(scene.eye_pos.xyz - in.world_pos);
    let fog_t = smoothstep(32.0, 105.0, dist);
    let fogged = mix(lit, scene.sky_horizon.rgb, fog_t * 0.82);

    let out_alpha = clamp(alpha + fresnel * (1.0 - alpha) * 0.55, 0.0, 1.0);
    return vec4<f32>(aces_filmic(fogged), out_alpha);
}
