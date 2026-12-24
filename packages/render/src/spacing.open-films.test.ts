/** Nothing goes through anything: films for the inner screen of foldables. */
import { films, stories } from '@storelit/films'
import { nothingTouches } from './spacing.casts'

nothingTouches([...films, ...stories].filter((f) => f.id.startsWith('fold-') && f.id.endsWith('open')))
