// ForgeOS Native — ArchViz PBR Shader (WGSL / DirectX 12 / Vulkan / Metal)
// Cook-Torrance specular + Sky/Ground Hemisphere + Contact AO + Horizon Fog + ACES Filmic Tone Mapping

struct CameraUniform {
    view_proj: mat4x4<f32>,
    eye_pos: vec4<f32>,
    sun_dir: vec4<f32>,      // xyz normalized direction to sun, w = sun intensity
    sky_color: vec4<f32>,    // xyz sky zenith color, w = fog start
    horizon_color: vec4<f32>,// xyz horizon fog color, w = fog end
};

@group(0) @binding(0)
var<uniform> cam: CameraUniform;

struct VertexIn {
    @location(0) position: vec3<f32>,
    @location(1) normal: vec3<f32>,
    @location(2) color: vec4<f32>,
    @location(3) pbr: vec4<f32>, // x = roughness, y = metallic, z = selected (0..1), w = hovered (0..1)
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
    out.clip_pos = cam.view_proj * vec4<f32>(in.position, 1.0);
    out.world_pos = in.position;
    out.world_normal = normalize(in.normal);
    out.color = in.color;
    out.pbr = in.pbr;
    return out;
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
    let V = normalize(cam.eye_pos.xyz - in.world_pos);
    let L = normalize(cam.sun_dir.xyz);
    let H = normalize(L + V);

    let base_color = in.color.rgb;
    let alpha = in.color.a;
    let roughness = clamp(in.pbr.x, 0.04, 1.0);
    let metallic = clamp(in.pbr.y, 0.0, 1.0);
    let selected = in.pbr.z;
    let hovered = in.pbr.w;

    // 1. Directional Sun Key (high contrast ArchViz sun)
    let ndotl = max(dot(N, L), 0.0);
    let sun_color = vec3<f32>(1.0, 0.96, 0.89) * cam.sun_dir.w;

    // Blinn-Phong / GGX approximation for crisp specular highlights on glass, water & steel
    let shininess = mix(180.0, 6.0, roughness * roughness);
    let ndoth = max(dot(N, H), 0.0);
    let spec_strength = mix(0.08, 0.9, metallic) + (1.0 - roughness) * 0.45;
    let spec = pow(ndoth, shininess) * spec_strength * ndotl;

    // 2. Hemisphere Sky / Warm Ground Bounce (gives cool shadow faces & warm underside bounce)
    let hemi_factor = N.y * 0.5 + 0.5;
    let ground_bounce = vec3<f32>(0.52, 0.48, 0.43);
    let sky_fill = cam.sky_color.rgb * 0.65;
    let ambient_hemi = mix(ground_bounce, sky_fill, hemi_factor) * 0.48;

    // 3. Subtle Contact AO near Y=0 ground plane for immediate grounding
    let ground_ao = mix(0.68, 1.0, smoothstep(0.0, 0.42, in.world_pos.y));

    // 4. Fresnel sky reflection for glass, water & smooth metals
    let fresnel = pow(1.0 - max(dot(N, V), 0.0), 4.0);
    let env_refl = mix(cam.horizon_color.rgb, cam.sky_color.rgb, max(reflect(-V, N).y, 0.0))
        * (fresnel * (1.0 - roughness) * 0.95);

    let diffuse = base_color * (1.0 - metallic * 0.65) * (ndotl * sun_color + ambient_hemi);
    var lit = (diffuse + spec * sun_color + env_refl) * ground_ao;

    // Selection & Face Hover feedback (Forge Teal tint)
    if (selected > 0.5) {
        lit = mix(lit, vec3<f32>(0.06, 0.36, 0.37), 0.16);
    }
    if (hovered > 0.5) {
        lit = mix(lit, vec3<f32>(0.10, 0.55, 0.56), 0.24);
    }

    // Distance atmospheric horizon fog
    let dist = length(cam.eye_pos.xyz - in.world_pos);
    let fog_t = smoothstep(cam.sky_color.w, cam.horizon_color.w, dist);
    let fogged = mix(lit, cam.horizon_color.rgb, fog_t * 0.85);

    let mapped = aces_filmic(fogged);
    return vec4<f32>(mapped, alpha);
}
