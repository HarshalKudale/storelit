/** Keyframes stay clear of everything: films for phones, tablets and computers. */
import { allFilms } from '@storelit/films'
import { staysClear } from './limits.casts'

staysClear(allFilms.filter((f) => !f.otherScreen))
