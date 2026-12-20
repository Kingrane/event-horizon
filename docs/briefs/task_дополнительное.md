LOCAL AUTONOMOUS ASSET PRODUCTION

You are operating as a local development agent with access to the filesystem, terminal, development tools and available graphics software.

You are authorized to create original assets, install necessary project-local dependencies, run asset generation scripts, launch development servers, execute tests and use available modeling tools.

Work within the project directory and preserve unrelated files and existing user data.

Do not limit yourself to generating application source code. Treat asset production as an independent and essential part of development.

SPACECRAFT PRODUCTION

The spacecraft is the visual identity of the experience. It must look like a deliberately designed, professionally modeled object.

Prefer creating an original spacecraft using Blender through automated Python scripts when Blender is available.

Build the spacecraft using a deliberate hard-surface modeling workflow:

- Develop a distinctive primary silhouette.
- Create the main fuselage using custom geometry.
- Add layered armor and ceramic hull panels.
- Build physically convincing engine housings.
- Model recessed propulsion assemblies.
- Add secondary mechanical structures.
- Create intentional panel seams and surface breaks.
- Include heat vents, thrusters, structural supports and navigation lights.
- Add subtle technical markings and material variation.
- Use appropriate bevels, normals and smooth shading.
- Maintain an organized object hierarchy.

The rear three-quarter view is especially important because the spacecraft will primarily be observed through a third-person chase camera.

Produce a visually coherent spacecraft, not an arbitrary accumulation of geometric primitives.

Use PBR materials and optimize geometry for real-time rendering.

Generate preview renders from front, rear, side, top and rear three-quarter views.

Inspect the renders when image inspection tools are available, identify visual weaknesses, and refine the model before integration.

Export the final spacecraft as an optimized GLB with separately identifiable engines, emissive elements and movable components.

If Blender is unavailable, create an equivalent procedural mesh pipeline using custom geometry, curves, lofted surfaces and reusable hard-surface components.

Do not depend on paid asset services, external generation APIs or unavailable credentials.

Keep asset-generation scripts in the repository so assets can be regenerated and modified.

Integrate dynamic engine effects, emissive intensity, environment reflections, navigation lighting and movement-responsive visual feedback inside the real-time engine.

PERFORMANCE ENGINEERING AND VALIDATION

Performance is a core product requirement, not a final polishing task.

The application must be an interactive real-time experience rather than a visually impressive scene that runs at unusable frame rates.

Target 60 FPS at 1080p on the available development hardware where feasible, with scalable quality settings for lower-powered systems.

Inspect the actual available graphics capabilities before committing to expensive rendering techniques.

Implement:

- Adaptive internal rendering resolution.
- Multiple graphics quality presets.
- Level-of-detail systems.
- Frustum and distance culling.
- GPU instancing for repeated geometry.
- Bounded shader iteration counts.
- Progressive world generation.
- Background workers for expensive CPU generation.
- Explicit GPU resource disposal.
- Cached procedural geometry and materials.
- Efficient post-processing.
- Stable simulation timing independent of rendering FPS.

Avoid performing unnecessary allocations, mesh reconstruction or large procedural calculations inside the main animation loop.

Separate simulation, rendering, world generation and physics.

Use simplified collision representations where appropriate.

Create a development diagnostics overlay showing:

- FPS.
- Frame time.
- Frame-time percentiles.
- Draw calls.
- Triangle count.
- Active world chunks.
- Internal render resolution.
- Current quality level.
- GPU timing and memory estimates where supported.

Implement realistic benchmark scenarios covering normal flight, high-speed flight, close proximity to complex geometry, world transitions and long exploration sessions.

Use actual browser execution and performance measurements whenever available.

Verify that hardware acceleration is active before interpreting benchmark results. Do not use software-rendered browser performance as a substitute for representative GPU testing.

Optimize measured bottlenecks rather than guessing.

When a visual effect exceeds the performance budget, introduce a scalable alternative rather than allowing the entire experience to become unplayable.

Do not silently disable core visual features merely to report higher FPS.

Provide an honest performance report including tested hardware, resolution, settings, observed frame times and any unverified targets.