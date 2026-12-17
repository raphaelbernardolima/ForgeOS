// ForgeOS Native — Physical Atmospheric Sky Dome & Night Sky Pass

struct SceneUniform {
    view_proj: mat4x4<f32>,
    inv_view_proj: mat4x4<f32>,
    sun_view_proj: mat4x4<f32>,
    eye_pos: vec4<f32>,
    sun_dir: vec4<f32>,
    sky_zenith: vec4<f32>,
    sky_horizon: vec4<f32>,
    lighting_mood: vec4<f32>, // x: 0=Day, 1=Sunset, 2=Night
    point_lights: array<vec4<f32>, 4>,
};

@group(0) @binding(0)
var<uniform> scene: SceneUniform;

struct SkyOut {
    @builtin(position) clip_pos: vec4<f32>,
    @location(0) ndc: vec2<f32>,
};

@vertex
fn vs_sky(@builtin(vertex_index) idx: u32) -> SkyOut {
    var verts = array<vec2<f32>, 3>(
        vec2<f32>(-1.0, -1.0),
        vec2<f32>( 3.0, -1.0),
        vec2<f32>(-1.0,  3.0),
    );
    let p = verts[idx];
    var out: SkyOut;
    out.clip_pos = vec4<f32>(p.x, p.y, 0.9999, 1.0);
    out.ndc = p;
    return out;
}

@fragment
fn fs_sky(in: SkyOut) -> @location(0) vec4<f32> {
    let far_h = scene.inv_view_proj * vec4<f32>(in.ndc.x, in.ndc.y, 1.0, 1.0);
    let world_far = far_h.xyz / max(abs(far_h.w), 1e-6);
    let ray_dir = normalize(world_far - scene.eye_pos.xyz);
    let is_night = scene.lighting_mood.x > 1.5;

    let up_t = clamp(ray_dir.y, 0.0, 1.0);
    var sky = mix(scene.sky_horizon.rgb, scene.sky_zenith.rgb, pow(up_t, 0.55));

    if (ray_dir.y < 0.0) {
        let down_t = clamp(-ray_dir.y * 4.0, 0.0, 1.0);
        let below = select(vec3<f32>(0.76, 0.80, 0.77), vec3<f32>(0.04, 0.06, 0.10), is_night);
        sky = mix(scene.sky_horizon.rgb, below, down_t);
    }

    let L = normalize(scene.sun_dir.xyz);
    let sun_cos = max(dot(ray_dir, L), 0.0);
    if (!is_night) {
        let halo = pow(sun_cos, 18.0) * 0.22;
        let disc = smoothstep(0.9985, 0.9996, sun_cos) * 0.95;
        sky += vec3<f32>(1.0, 0.95, 0.84) * (halo + disc);
    } else {
        // Subtle moon glow in night mode
        let moon = smoothstep(0.9990, 0.9997, sun_cos) * 0.65;
        sky += vec3<f32>(0.78, 0.88, 1.0) * moon;
    }

    return vec4<f32>(clamp(sky, vec3<f32>(0.0), vec3<f32>(1.0)), 1.0);
}
