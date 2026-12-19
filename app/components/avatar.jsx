// All four layers share the same eye line and hat brim on a 128-unit canvas.
const fur = [
  '#ff9846',
  '#d59b61',
  '#f9f2da',
  '#ffe1eb',
  '#ff6b32',
  '#9cd866',
  '#99b9ce',
  '#ffca56',
]
const ink = '#211b25'
const cream = '#fff4d9'
const blush = '#ff8476'

function Pair({ children }) {
  return (
    <>
      {children}
      <g transform="translate(128 0) scale(-1 1)">{children}</g>
    </>
  )
}

function Animal({ kind }) {
  const color = fur[kind]
  const ears = [
    <path d="M20 57 15 18Q15 10 22 14L50 34Z" />,
    <path fill="#965741" d="M42 36Q26 21 14 43T13 81Q26 91 33 68Z" />,
    <circle fill="#474054" cx="29" cy="37" r="17" />,
    <g>
      <path d="M32 50Q7 8 25 4Q39 0 48 39Z" />
      <path d="M26 15 36 36" stroke={blush} strokeWidth="6" />
    </g>,
    <g>
      <path d="M22 58 9 17Q5 4 17 11L50 34Z" />
      <path fill={ink} d="M19 24 35 36 26 43Z" />
    </g>,
    <circle cx="38" cy="45" r="21" />,
    <g>
      <circle cx="24" cy="47" r="20" />
      <circle cx="24" cy="47" r="12" fill="#f5bbac" />
    </g>,
    <circle cx="27" cy="35" r="14" />,
  ]
  const markings = [
    <Pair>
      <path d="M24 67 33 69M24 77 31 76M43 39 48 45" stroke="#ac471c" />
    </Pair>,
    <ellipse cx="44" cy="58" rx="16" ry="19" fill="#995236" stroke="none" />,
    <Pair>
      <ellipse
        cx="44"
        cy="59"
        rx="17"
        ry="19"
        transform="rotate(25 44 59)"
        fill="#443e53"
        stroke="none"
      />
    </Pair>,
    <path fill={cream} d="M57 81h14v12H57zM64 81v12" strokeWidth="2" />,
    <Pair>
      <path fill={cream} stroke="none" d="M21 64Q45 62 63 81V94Q31 94 21 64Z" />
    </Pair>,
    <path d="M38 76Q64 100 90 76" fill="none" />,
    <path fill="#443849" d="M56 74Q57 57 64 57T72 74Q64 83 56 74Z" />,
    <Pair>
      <circle cx="55" cy="79" r="10" fill={cream} stroke="none" />
    </Pair>,
  ]
  return (
    <g fill={color}>
      {kind === 7 && (
        <path
          fill="#d86b34"
          d="M12 43Q5 19 30 22Q38 5 58 17Q74 1 93 20Q121 15 116 43Q132 53 118 72Q126 93 102 96Q88 114 66 101Q42 118 30 97Q3 96 10 73Q-3 56 12 43Z"
        />
      )}
      <Pair>{ears[kind]}</Pair>
      <path d="M21 59Q21 24 64 24T107 59Q114 96 64 96T21 59Z" />
      {markings[kind]}
      <Pair>
        <ellipse cx="36" cy="73" rx="6" ry="3" fill={blush} stroke="none" />
        <ellipse cx="45" cy="57" rx="6" ry="8" fill={ink} stroke={cream} strokeWidth="2" />
        <circle cx="43" cy="54" r="2" fill="white" stroke="none" />
      </Pair>
      {kind !== 5 && kind !== 6 && (
        <path fill={kind === 3 ? blush : ink} d="M58 71Q64 68 70 71L64 76Z" />
      )}
      {kind !== 5 && <path d="M53 79Q59 85 64 76Q69 85 75 79" strokeWidth="3" fill="none" />}
    </g>
  )
}

function Outfit({ kind }) {
  const colors = [
    '#bb91ff',
    '#579beb',
    '#fff3d2',
    '#455375',
    '#ef5958',
    '#42c994',
    '#fa9c25',
    '#5994b5',
  ]
  const details = [
    <Pair>
      <path d="M51 94 54 112M50 116H78" stroke={cream} />
      <path d="M38 90 55 101" stroke="#613795" />
    </Pair>,
    <Pair>
      <path d="M35 95 41 123H64V106H49L47 90" fill="#3862b9" />
      <circle cx="45" cy="109" r="3" fill="#ffe77d" stroke="none" />
    </Pair>,
    <path d="M29 104H99M25 114H103" stroke="#3176ad" strokeWidth="5" />,
    <g>
      <path fill={cream} d="M40 90 64 123 88 90Z" />
      <path d="M64 94 56 112 64 123 72 112Z" fill="#ee6355" />
    </g>,
    <g>
      <path fill={cream} d="M64 101 49 94V112L64 104 79 112V94Z" />
      <path d="M64 111v6" />
    </g>,
    <path
      d="M64 97 68 104 77 105 70 111 72 119 64 115 56 119 58 111 51 105 60 104Z"
      fill="#ffdf69"
      strokeWidth="2"
    />,
    <Pair>
      <path d="M38 91 45 108 64 97" fill="#ffde82" />
      <path d="M64 98V122" strokeWidth="2" />
    </Pair>,
    <g>
      <path fill="#f16640" d="M34 91Q68 100 94 89L93 101 51 105 45 122H30L39 102Z" />
      <path d="M44 107 36 105" stroke={cream} />
    </g>,
  ]
  return (
    <g>
      <path fill={colors[kind]} d="M21 123Q21 86 64 85T107 123Z" />
      {details[kind]}
    </g>
  )
}

function Hat({ kind }) {
  return [
    <g fill="#f35445">
      <path d="M33 32Q36 7 62 8T94 33Z" />
      <path d="M42 31Q49 24 85 26L109 32Q110 39 93 38L46 37Z" fill="#f9924e" />
      <path stroke={cream} d="M57 18H67" />
    </g>,
    <g fill="#44c3b4">
      <circle cx="64" cy="9" r="6" fill="#ffca53" />
      <path d="M35 36Q36 13 64 13T93 36Z" />
      <rect x="31" y="27" width="66" height="12" rx="5" />
      <path stroke="#257579" d="M46 30V36M56 30V36M66 30V36M76 30V36" />
    </g>,
    <g fill="#4e446f">
      <path d="M42 33 38 7Q64 2 90 7L86 33Z" />
      <path d="M43 25H85" stroke="#ffb960" strokeWidth="7" />
      <rect x="28" y="30" width="72" height="8" rx="4" />
    </g>,
    <g fill="#ffcf55">
      <path d="M29 38 26 10 47 24 64 5 81 24 102 10 99 38Z" />
      <path d="M58 29 64 22 70 29 64 35Z" fill="#f8574f" strokeWidth="2" />
    </g>,
    <g fill="#efb576">
      <path d="M31 34 41 11Q45 5 64 13Q83 5 87 11L97 34Z" />
      <path d="M40 25H88" stroke="#ac4b2d" strokeWidth="7" />
      <path d="M17 24Q64 37 111 24Q104 43 64 38Q24 43 17 24Z" />
    </g>,
    <g fill="#a887f2">
      <path d="M36 32 44 12Q64 6 84 12L92 32Z" />
      <path d="M37 25 25 38Q64 33 103 38L91 25Z" />
      <path d="M58 18 70 18" stroke={cream} />
    </g>,
    <g fill={cream}>
      <path d="M39 34Q20 17 42 12Q47 1 64 7Q80 1 86 12Q108 17 89 34Z" />
      <rect x="38" y="27" width="52" height="11" rx="3" />
    </g>,
    <g fill="#efa1ca">
      <path d="M65 15 72 5" />
      <path d="M32 29Q15 17 54 11Q96 5 101 21T88 35H41Z" />
      <path d="M39 34H88" stroke="#8d466b" strokeWidth="6" />
    </g>,
  ][kind]
}

function Glasses({ kind }) {
  const shapes = [
    <circle cx="45" cy="57" r="14" />,
    <rect x="29" y="46" width="30" height="22" rx="5" />,
    <path d="M28 46H57L56 60Q48 80 32 62Z" fill="#403b50" />,
    <path d="M26 44 57 50Q58 73 37 67Z" stroke="#a72d46" />,
    <path d="M27 51 43 42 59 50 55 66 40 70 30 62Z" />,
    <path d="M27 46H59V61H54V66H34V60H28Z" fill="#1e2034" />,
    <path d="M28 52Q31 43 57 47Q60 75 42 69Z" fill="#43619c" />,
    <path d="M45 69 30 56Q25 40 45 48Q62 39 59 55Z" fill="#e64e69" />,
  ]
  return (
    <g fill="#ffeac52b" strokeWidth="4">
      <path d="M21 51 30 52M57 54Q64 50 71 54M98 52 107 51" />
      <Pair>
        {shapes[kind]}
        <path d="M35 55 40 50" stroke="white" strokeWidth="3" />
      </Pair>
    </g>
  )
}

export function Avatar({ code }) {
  if (code == null) return null
  return (
    <svg
      className="animal"
      data-avatar={code}
      viewBox="0 0 128 128"
      aria-hidden="true"
      stroke={ink}
      strokeWidth="4"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <Outfit kind={(code >> 3) & 7} />
      <Animal kind={code & 7} />
      <Hat kind={(code >> 6) & 7} />
      <Glasses kind={(code >> 9) & 7} />
    </svg>
  )
}
