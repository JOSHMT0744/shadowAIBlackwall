{/* Horizontal double helix — light mode, scrolls left-to-right */}
{/* Add this keyframe to a <style> block:
@keyframes helixScrollH {
  0% { transform: translateX(0); }
  100% { transform: translateX(-50%); }
}
*/}

<div className="w-full h-full relative overflow-hidden bg-neutral-100 rounded">
  <div
    style={{ animation: "helixScrollH 12s linear infinite" }}
    className="flex flex-row items-center h-full"
  >
    {[...Array(2)].map((_, dup) => {
      const bases = ["T", "C", "G", "A", "G", "A", "T", "C", "G", "T", "A", "C"];
      const comps: Record<string, string> = { T: "A", A: "T", C: "G", G: "C" };
      const steps = 12;
      return bases.map((b, i) => {
        const t = (i % steps) / steps;
        const raw = Math.sin(t * Math.PI);
        const spread = Math.pow(raw, 0.6);
        const gap = Math.round(spread * 8);
        const c = comps[b];
        if (gap === 0) {
          return (
            <div
              key={`${dup}-${i}`}
              className="flex flex-col items-center justify-center font-unique text-sm text-neutral-700 shrink-0"
              style={{ width: 28 }}
            >
              <span>{b}</span>
              <span>{c}</span>
            </div>
          );
        }
        const dots = Array(gap).fill("·");
        return (
          <div
            key={`${dup}-${i}`}
            className="flex flex-col items-center justify-center font-unique text-sm text-neutral-700 shrink-0"
            style={{ width: 28 }}
          >
            <span>{b}</span>
            <div className="flex flex-col items-center leading-none">
              {dots.map((d, di) => (
                <span key={di} className="text-[8px] text-neutral-400">{d}</span>
              ))}
            </div>
            <span>{c}</span>
          </div>
        );
      });
    })}
  </div>
  <div
    className="absolute top-0 bottom-0 left-0 w-16 pointer-events-none z-10"
    style={{ background: "linear-gradient(to right, rgb(245,245,245) 30%, transparent)" }}
  />
  <div
    className="absolute top-0 bottom-0 right-0 w-16 pointer-events-none z-10"
    style={{ background: "linear-gradient(to left, rgb(245,245,245) 30%, transparent)" }}
  />
</div>
