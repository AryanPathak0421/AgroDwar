import full from '../../app/src/assets/logo/full.png';
import mark from '../../app/src/assets/logo/mark.png';

/** The sign alone, on a white tile: it is dark green, and so is what is behind it. */
export default function Logo() {
  return <span className="logo"><img src={mark} alt="" /></span>;
}
export const FullLogo = () => (
  <img className="full-logo" src={full} alt="Agro Total, complete agriculture solutions" width="553" height="454" />
);
