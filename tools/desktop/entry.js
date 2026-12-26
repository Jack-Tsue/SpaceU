import {createVisuals} from './visuals.js'
import {enhanceSteel} from './steel.js'
import {makeLaunchPlume} from './launch-plume.js'
import {makeFlightPlumes} from './engines.js'
import {makeCinema} from './cinema.js'
import {prime,primeInstruments,primeDescent} from './prepare.js'
import {trackingShot,hullCamera,dispenserCamera,frameStages} from './optics.js'
import {makeShock} from './entry-heat.js'
import {makeOverflight} from './descent.js'
import {makeCloudHistory} from './cloud-history.js'
import * as coastSurvey from './estuary.js'
import {sunlight,laguna,earth} from './geography.js'
import {orbitLighting,orbitalSky} from './planet.js'
globalThis.spaceuVisuals=Object.assign(createVisuals(window),{
  prime,primeInstruments,primeDescent,trackingShot,hullCamera,dispenserCamera,frameStages,makeShock,makeOverflight,makeCloudHistory,makeCinema,enhanceSteel,makeLaunchPlume,makeFlightPlumes,
  sunlight,laguna,earth,orbitLighting,orbitalSky,coastSurvey
})
