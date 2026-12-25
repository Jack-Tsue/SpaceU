import {createVisuals} from './visuals.js'
import {enhanceSteel} from './steel.js'
import {makeLaunchPlume} from './launch-plume.js'
import {makeCinema} from './cinema.js'
import {sunlight,track,earth} from './geography.js'
globalThis.spaceuVisuals=Object.assign(createVisuals(window),{makeCinema,enhanceSteel,makeLaunchPlume,sunlight,track,earth})
