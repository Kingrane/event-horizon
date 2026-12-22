import type { AirProfile } from './air-types.ts'
import nereid from './air-nereid.ts'
import rime from './air-rime.ts'
import ochre from './air-ochre.ts'
import prism from './air-prism.ts'

export const AIR_PROFILES: Record<string, AirProfile> = {
  nereid,
  vela: nereid,
  rime,
  ochre,
  prism
}
