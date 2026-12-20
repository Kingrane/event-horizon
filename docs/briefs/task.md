Build EVENT HORIZON — a breathtaking real-time third-person spacecraft exploration simulator centered around a physically convincing black hole.

This is a playable cinematic spaceflight experience, not a website, cockpit simulator, static shader demonstration or background animation.

Use the attached reference as the visual target for spacecraft design, camera composition, astronomical rendering, lighting, material quality and atmosphere. Render everything dynamically in real time.

CORE EXPERIENCE

The player controls a beautifully detailed research spacecraft from an external third-person perspective.

Begin far away from the black hole, where it occupies only a small portion of the sky. Allow the player to approach it, orbit it, fly above and below the accretion disk, descend toward the event horizon, escape its gravitational influence or deliberately fall inside.

The experience must communicate an extraordinary sense of astronomical scale and physical presence.

SPACECRAFT

Create an original, highly detailed spacecraft with a distinctive silhouette, layered ceramic hull panels, exposed mechanical structures, metallic components, recessed engine assemblies, navigation lights and subtle surface imperfections.

Use physically based materials. The spacecraft must receive dynamic illumination from the accretion disk, including warm reflected light, changing highlights and deep directional shadows.

Create procedural engine exhaust with luminous cores, transparent turbulent plasma, directional trails and intensity that responds to actual thrust.

Do not use a basic collection of unrefined primitives as the final spacecraft.

CAMERA AND FLIGHT

The default camera is an external chase camera positioned behind and slightly above the spacecraft. The ship should occupy approximately 8–13 percent of the screen width.

Implement smooth spring-damped camera following, subtle orientation lag, dynamic FOV, responsive banking, controlled acceleration and physically inspired momentum.

Support immediate, enjoyable flight controls:

- Mouse for steering.
- W/S for acceleration and braking.
- A/D for lateral thrust.
- Q/E for roll.
- Space/Ctrl for vertical thrust.
- Shift for boost.
- Right mouse drag for independent camera orbit.
- C to cycle camera modes.
- H to hide all interface elements.

Include chase, orbital, cinematic flyby, distant scale and free-camera modes.

Normal flight should feel graceful and responsive. Boost should feel dramatically faster through engine intensity, camera displacement, directional star streaking and subtle optical compression.

Implement optional flight stabilization, orbital assistance and an authentic inertial mode.

BLACK HOLE

Invest the majority of graphics development effort into the black hole.

Implement gravitational lensing through custom GPU shaders using numerical Schwarzschild light-ray deflection or a precomputed physically inspired lookup solution.

The black hole must exist at a consistent three-dimensional location with meaningful distance and scale.

Render:

- A perfectly dark gravitational shadow.
- A delicate photon-ring region.
- Continuous gravitational distortion of background stars.
- A turbulent rotating accretion disk.
- Gravitationally lensed secondary disk images.
- Differential plasma rotation.
- Temperature-dependent thermal colors.
- Relativistic Doppler-inspired brightness asymmetry.
- Layered incandescent plasma filaments.

The apparent disk geometry must change correctly when flying around, above and below the black hole.

Avoid flat billboards, black spheres with glowing outlines, ordinary torus geometry and decorative fake lensing.

Use consistent gravitational acceleration, meaningful orbital dynamics and stable integration. Account for astronomical scale using normalized simulation units and camera-relative rendering where necessary.

THE DESCENT

As the spacecraft approaches the critical region, gradually intensify environmental lensing, gravitational acceleration, reflected light, instrument behavior and audio.

Create an original speculative 8–12 second event horizon sequence.

The surrounding universe folds into a distorted luminous structure. The spacecraft remains visible as ordinary spatial relationships dissolve. Its previous flight trajectory becomes suspended in a higher-dimensional geometric environment.

The camera temporarily detaches, revealing the player's entire journey as a luminous spatial sculpture before a new astronomical environment reconstructs itself around the ship.

Make this a seamless real-time transformation. Treat the higher-dimensional sequence as artistic science fiction rather than established physics.

PRESENTATION

Use a minimal, elegant aerospace HUD with speed, distance, gravitational intensity, orientation and trajectory assistance.

Keep the overwhelming majority of the screen dedicated to the spacecraft and environment.

Create procedural spatial audio with engine resonance, thrust, structural vibration and gravitational sonification. Include mute and reduced-motion options.

TECHNOLOGY

Use TypeScript, Three.js, WebGL2 and custom GLSL shaders. Implement adaptive resolution, efficient ray sampling, HDR tone mapping, restrained bloom, anti-aliasing and scalable quality settings.

Prioritize exceptional black hole rendering, enjoyable spacecraft controls and cinematic camera behavior before secondary features.

Build the actual working application. Test approaching, orbiting, escaping, boosting, changing viewpoints and crossing the event horizon.

The final experience should make the player feel extraordinarily small inside an unimaginably large universe.