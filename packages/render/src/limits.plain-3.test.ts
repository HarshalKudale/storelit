/** Keyframes stay clear of everything: the rest of them. */
import { allFilms } from '@storelit/films'
import { staysClear } from './limits.casts'

staysClear(allFilms.filter((f) => !f.otherScreen).filter((_, i) => i % 3 === 2))
