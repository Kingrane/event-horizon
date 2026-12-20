// The first system uses one fixed inertial length unit. Only the optics are in Rs.
export const LIGHT_SPEED=16 // simulation units / second
export const METRES_PER_UNIT=299792458/LIGHT_SPEED
export const SHIP_UNIT=10/METRES_PER_UNIT
export const MASS=48 // Schwarzschild radius, in simulation units
export const GRAVITY=MASS*LIGHT_SPEED**2/2
export const THRUST_STEPS=[.25,.5,1,2,4,8,16,24,32,48] as const
export const BOOST=6.7
export const CRUISE=48
export const TRANSFER=192
export const arrivalTime=5.8
export const fallTime=13.8
