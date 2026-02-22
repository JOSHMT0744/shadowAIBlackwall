{/* Daemon Emissions tab — extracted from menu/page.tsx lines 489-568 */}
<div
  className="w-1/3 cursor-pointer h-full bg-neutral-320 flex flex-col p-2"
  onClick={() => router.push("/emission")}
>
  <div className="bg-neutral-50 text-sm py-2 px-4 w-fit flex space-x-2 items-center">
    <div
      className="w-2 h-2 bg-lime-400 rounded-full"
      style={{ animation: "blink 2s ease-in-out infinite" }}
    />
    <span>DAEMON EMISSIONS</span>
  </div>
  <div className="flex-1 w-full relative overflow-hidden">
    <div
      style={{ animation: "helixScroll 10s linear infinite" }}
      className="flex flex-col items-center"
    >
      {[...Array(2)].map((_, dup) => {
        const bases = ["T", "C", "G", "A", "G", "A", "T", "C", "G", "T", "A", "C"];
        const comps: Record<string, string> = { T: "A", A: "T", C: "G", G: "C" };
        const steps = 12;
        return bases.map((b, i) => {
          const t = (i % steps) / steps;
          const raw = Math.sin(t * Math.PI);
          const spread = Math.pow(raw, 0.6);
          const gap = Math.round(spread * 12);
          const c = comps[b];
          if (gap === 0) {
            return (
              <div
                key={`${dup}-${i}`}
                className="flex justify-center font-unique text-xl text-neutral-950"
                style={{ lineHeight: "1.8" }}
              >
                <span>{b}{c}</span>
              </div>
            );
          }
          const dots = "·".repeat(gap);
          return (
            <div
              key={`${dup}-${i}`}
              className="flex justify-center font-unique text-xl text-neutral-950 whitespace-nowrap"
              style={{ lineHeight: "1.8" }}
            >
              <span>{b}</span>
              <span className="text-sm flex items-center mx-1">{dots}</span>
              <span>{c}</span>
            </div>
          );
        });
      })}
    </div>
    <div
      className="absolute top-0 left-0 right-0 h-20 pointer-events-none z-10"
      style={{ background: "linear-gradient(to bottom, #c8c8c8 30%, transparent)" }}
    />
    <div
      className="absolute bottom-0 left-0 right-0 h-20 pointer-events-none z-10"
      style={{ background: "linear-gradient(to top, #c8c8c8 30%, transparent)" }}
    />
  </div>
  <div className="h-18 w-full flex space-x-2">
    <div className="w-7/8 h-full bg-neutral-200">
      <div className="h-full w-full bg-neutral-50 p-2 flex flex-col">
        <h3 className="text-3xl">10</h3>
        <p className="text-xs">Agents</p>
      </div>
    </div>
    <div className="flex-1 h-full flex flex-col">
      <div className="w-full h-2/3 text-sm items-center p-1 bg-neutral-50 flex flex-col">
        <span>5</span>
        <span className="border-neutral-300 w-1/2 border"></span>
        <span>5</span>
      </div>
      <div className="w-full h-1/3 bg-neutral-950 text-neutral-50 text-center tracking-tight">
        GEN
      </div>
    </div>
  </div>
</div>

{/* Required keyframes (add to a <style> block):
@keyframes blink {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.2; }
}
@keyframes helixScroll {
  0% { transform: translateY(0); }
  100% { transform: translateY(-50%); }
}
*/}
