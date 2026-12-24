/** Nothing goes through anything: realistic mockups for the inner screen of foldables. */
import { scenes } from '@storelit/films'
import { nothingTouches } from './spacing.casts'

nothingTouches(scenes.filter((f) => f.id.startsWith('fold-') && f.id.endsWith('open')))
