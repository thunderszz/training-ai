import {useEffect, useRef, useState} from 'react';

// The 3D office inside the app. Three.js is heavy, so it is downloaded only when needed; if the 3D does not start, the picture stays.
export function Ufficio({foto, parti, nome, guaio, stretto, className = ''}) {
  const tela = useRef(null), vetrina = useRef(null), ultimo = useRef(null), [pronto, setPronto] = useState(false);
  ultimo.current = {parti, nome, guaio};
  useEffect(() => {
    let vivo = true;
    import('../gioco/vetrina.js').then(m => { if (!vivo) return; vetrina.current = m.montaVetrina(tela.current, {...ultimo.current, stretto}); setPronto(true); }).catch(() => {});
    return () => { vivo = false; vetrina.current?.via(); vetrina.current = null; };
  }, []); // eslint-disable-line
  const chiave = JSON.stringify([parti, nome, guaio]);
  useEffect(() => { vetrina.current?.cambia({parti, nome, guaio}); }, [chiave]); // eslint-disable-line
  return <div className={`ufficio ${className}`} aria-hidden="true">{foto && !pronto && <img src={foto} alt=""/>}<canvas ref={tela} className={pronto ? 'pronto' : ''}/></div>;
}
