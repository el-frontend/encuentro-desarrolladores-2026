// Worker only. Inline imports keep the originals out of the public asset directory.
import eltoque from './eltoque-logo-blanco.svg?inline'
import cubapk from './cubapk.png?inline'
import capo from './capo-digital.webp?inline'
import qvapay from './qvapay.png?inline'
import avangenio from './avangenio.svg?inline'
import telson from './telson-security.svg?inline'

export const sponsors = {
  main: [
    {
      name: 'elTOQUE', url: 'https://eltoque.com/en', logo: eltoque, style: 'full', size: [1185, 246],
      presentation: {
        slide: 'platforms',
        title: 'API de tasas',
        benefits: [
          'Integra tasas informales y oficiales.',
          'Consulta tres meses de tasas informales.',
        ],
        links: [
          { label: 'Documentación de la API', url: 'https://tasas.eltoque.com/docs/' },
          { label: 'Solicitar acceso', url: 'https://tasas-token.eltoque.com/' },
        ],
      },
    },
    {
      name: 'QvaPay', url: 'https://www.qvapay.com/', logo: qvapay, style: 'regular', size: [800, 800],
      presentation: {
        slide: 'payments',
        title: 'Integra pagos digitales',
        benefits: [
          'Acepta pagos en tu app o tienda con la API.',
          'Crea enlaces de cobro para compartir con tus clientes.',
          'Confirma los pagos en tu sistema mediante webhooks.',
        ],
        links: [
          { label: 'Abrir QvaPay', url: 'https://www.qvapay.com/' },
          { label: 'Documentación de la API', url: 'https://www.qvapay.com/docs' },
        ],
      },
    },
    {
      name: 'Cubapk', url: 'https://cubapk.com/', logo: cubapk, style: 'mono', size: [124, 128],
      presentation: {
        slide: 'platforms',
        title: 'Apps para Cuba',
        benefits: [
          'Descubre apps para conexiones lentas.',
          'Sigue enlaces oficiales y sugiere apps.',
        ],
        links: [{ label: 'Explorar el catálogo', url: 'https://cubapk.com/' }],
      },
    },
  ],
  partners: [
    { name: 'Capo Digital', url: 'https://www.capodigital.app/', logo: capo, style: 'wide', size: [512, 148] },
    { name: 'Avangenio', url: 'https://avangenio.com/', logo: avangenio, style: 'spaced', size: [32, 29] },
    { name: 'Telson Security', url: 'https://telsonsecurity.com/es', logo: telson, style: 'wide', size: [1887, 616] },
  ],
}
