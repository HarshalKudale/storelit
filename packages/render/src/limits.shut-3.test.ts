/** Keyframes stay clear of everything: a third of the films for the outer screen of foldables. */
import { allFilms } from '@storelit/films'
import { staysClear } from './limits.casts'

staysClear(allFilms.filter((f) => f.otherScreen && !f.id.endsWith('-open')).filter((_, i) => i % 3 === 2))
