/** Nothing goes through anything: films for the outer screen of foldables. */
import { films, stories } from '@storelit/films'
import { nothingTouches } from './spacing.casts'

nothingTouches([...films, ...stories].filter((f) => f.otherScreen && !f.id.endsWith('-open')))
