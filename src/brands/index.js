// Worker only. Inline imports keep the originals out of the public asset directory.
import eltoque from './eltoque-logo-blanco.svg?inline'
import cubapk from './cubapk.png?inline'
import capo from './capo-digital.webp?inline'
import qvapay from './qvapay.png?inline'
import avangenio from './avangenio.svg?inline'
import telson from './telson-security.svg?inline'

export const sponsors = {
  main: [
    { name: 'elTOQUE', url: 'https://eltoque.com/en', logo: eltoque, style: 'full', size: [1185, 246] },
    { name: 'QvaPay', url: 'https://www.qvapay.com/', logo: qvapay, style: 'regular', size: [800, 800] },
    { name: 'Cubapk', url: 'https://cubapk.com/', logo: cubapk, style: 'mono', size: [124, 128] },
  ],
  partners: [
    { name: 'Capo Digital', url: 'https://www.capodigital.app/', logo: capo, style: 'wide', size: [512, 148] },
    { name: 'Avangenio', url: 'https://avangenio.com/', logo: avangenio, style: 'spaced', size: [32, 29] },
    { name: 'Telson Security', url: 'https://telsonsecurity.com/es', logo: telson, style: 'wide', size: [1887, 616] },
  ],
}
