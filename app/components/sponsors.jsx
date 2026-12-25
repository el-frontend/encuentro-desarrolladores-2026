import './sponsors.css'

function Brand({ brand, linked }) {
  const { name, logo, url, style, size: [width, height] = [] } = brand
  const Tag = linked ? 'a' : 'span'
  const link = linked ? { href: url, target: '_blank', rel: 'noopener noreferrer' } : {}
  return (
    <Tag className={'sponsorMark ' + style} {...link}>
      <img src={logo} alt={name} width={width} height={height} />
      {style === 'mono' ? (
        <strong aria-hidden="true">
          {name.slice(0, 4)}
          <span>{name.slice(4)}</span>
        </strong>
      ) : (
        (style === 'regular' || style === 'spaced') && (
          <strong aria-hidden="true">{name}</strong>
        )
      )}
    </Tag>
  )
}

function Brands({ brands, featured = false, linked = false }) {
  return (
    <div className="sponsorNames">
      <div className="sponsorLead">
        <small>Patrocinio principal</small>
        <div className="jointSponsor">
          {brands.main.map((brand) => (
            <Brand key={brand.name} brand={brand} linked={linked} />
          ))}
        </div>
      </div>
      {!featured && (
        <div className="partnerMarks">
          {brands.partners.map((brand) => (
            <Brand key={brand.name} brand={brand} linked={linked} />
          ))}
        </div>
      )}
    </div>
  )
}

export function Sponsors({ brands }) {
  if (!brands) return null
  return (
    <section className="sponsorBand" id="patrocinadores" aria-labelledby="sponsorHeading">
      <h2 id="sponsorHeading">Patrocinadores</h2>
      <Brands brands={brands} linked />
    </section>
  )
}

export function SponsorControls({ room }) {
  const { state, host, brands, command, status } = room
  if (!host) return null
  const visible = state.sponsorsVisible
  return (
    <section className="sponsorControls" aria-label="Patrocinadores">
      <div className="spread">
        <div>
          <b>Patrocinadores</b>
          <small role="status">
            {visible ? 'Visibles en la web y en la sala' : 'Ocultos para el público'}
          </small>
        </div>
        <button
          type="button"
          role="switch"
          aria-label="Mostrar patrocinadores"
          aria-checked={visible}
          disabled={!!status || !brands}
          onClick={() => command('sponsors', { visible: !visible })}
        >
          <span aria-hidden="true" />
        </button>
      </div>
      <details>
        <summary>Vista previa privada</summary>
        <div className="sponsorPreview">
          {brands ? <Brands brands={brands} linked /> : 'Cargando marcas…'}
        </div>
      </details>
    </section>
  )
}

export function SponsorSlide({ kind, brands }) {
  if (!brands) return null
  const featured = kind === 'featured'
  return (
    <div className={'sponsorScene ' + kind}>
      <div className="art" />
      <div className="sponsorContent">
        {!featured && (
          <h1>{kind === 'opening' ? 'Nos acompañan' : '¡Gracias por hacerlo posible!'}</h1>
        )}
        <Brands brands={brands} featured={featured} />
        {featured && (
          <p>
            Gracias por apoyar a la comunidad de desarrolladores cubanos y hacer posibles los
            sorteos del encuentro.
          </p>
        )}
      </div>
    </div>
  )
}
