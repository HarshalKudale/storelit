/** Keyframes stay clear of everything: a third of the films for phones, tablets and computers. */
import { allFilms } from '@storelit/films'
import { staysClear } from './limits.casts'

staysClear(allFilms.filter((f) => !f.otherScreen).filter((_, i) => i % 3 === 0))
