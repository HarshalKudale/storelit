/** Keyframes stay clear of everything: another third of them. */
import { allFilms } from '@storelit/films'
import { staysClear } from './limits.casts'

staysClear(allFilms.filter((f) => !f.otherScreen).filter((_, i) => i % 3 === 1))
