/** Nothing goes through anything: realistic mockups for the outer screen of foldables. */
import { scenes } from '@storelit/films'
import { nothingTouches } from './spacing.casts'

nothingTouches(scenes.filter((f) => f.otherScreen && !f.id.endsWith('-open')))
