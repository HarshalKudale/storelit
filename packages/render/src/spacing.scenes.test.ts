/** Nothing goes through anything: realistic mockups for phones, tablets and computers. */
import { scenes } from '@storelit/films'
import { nothingTouches } from './spacing.casts'

nothingTouches(scenes.filter((f) => !f.otherScreen))
