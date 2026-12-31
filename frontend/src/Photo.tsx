const own = import.meta.glob<string>('../../app/src/assets/photos/{s,p,e}[0-9]*.jpg', {
  eager: true,
  query: '?url',
  import: 'default',
});

/** Photos that came with the app have a short name; added ones have an address. */
const addressOf = (photo: string) => own[`../../app/src/assets/photos/${photo}`] ?? photo;

export default function Photo({ photo, name, large }: { photo: string | null; name: string; large?: boolean }) {
  const className = large ? 'photo large' : 'photo';
  return photo ? (
    <img className={className} src={addressOf(photo)} alt="" />
  ) : (
    <span className={className} aria-hidden="true">
      {name.trim().charAt(0).toUpperCase() || '+'}
    </span>
  );
}
