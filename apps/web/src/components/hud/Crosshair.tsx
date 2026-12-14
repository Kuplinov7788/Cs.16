/** Classic four-line crosshair with a centre gap (pure CSS). */
export function Crosshair() {
  const line = 'absolute bg-hud shadow-[0_0_2px_rgba(0,0,0,0.9)]';
  return (
    <div className="absolute left-1/2 top-1/2 h-0 w-0" data-testid="crosshair" aria-hidden>
      <span className={`${line} -top-[11px] -left-px h-[7px] w-[2px]`} />
      <span className={`${line} top-[4px] -left-px h-[7px] w-[2px]`} />
      <span className={`${line} -left-[11px] -top-px h-[2px] w-[7px]`} />
      <span className={`${line} left-[4px] -top-px h-[2px] w-[7px]`} />
    </div>
  );
}
