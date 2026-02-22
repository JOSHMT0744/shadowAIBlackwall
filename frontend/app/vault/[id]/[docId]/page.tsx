"use client";

import ConfirmDialog from "@/components/ConfirmDialog";
import { useBreadcrumb } from "@/lib/vaultBreadcrumb";
import { useParams, useRouter } from "next/navigation";
import React, {
    useCallback,
    useEffect,
    useMemo,
    useRef,
    useState,
} from "react";
import ReactMarkdown, { Components } from "react-markdown";
import remarkGfm from "remark-gfm";

type Block =
  | { type: "title"; text: string }
  | { type: "h2"; text: string }
  | { type: "h3"; text: string }
  | { type: "p"; text: string }
  | { type: "list"; items: string[] };

interface DocItem {
  name: string;
  category: string;
  code: number;
  status: string;
  docFile?: string;
}

function renderBlock(
  block: Block,
  i: number,
  refs: React.MutableRefObject<Record<number, HTMLElement | null>>,
) {
  const refCb = (el: HTMLElement | null) => {
    refs.current[i] = el;
  };

  switch (block.type) {
    case "title":
      return (
        <h1
          key={i}
          ref={refCb}
          data-block-idx={i}
          className="text-[2.25rem] leading-tight font-bold text-neutral-50 mb-6"
        >
          {block.text}
        </h1>
      );
    case "h2":
      return (
        <h2
          key={i}
          ref={refCb}
          data-block-idx={i}
          className="text-2xl font-semibold text-neutral-50 mt-10 mb-3"
        >
          {block.text}
        </h2>
      );
    case "h3":
      return (
        <h3
          key={i}
          ref={refCb}
          data-block-idx={i}
          className="text-lg font-semibold text-neutral-200 mt-7 mb-2"
        >
          {block.text}
        </h3>
      );
    case "p":
      return (
        <p
          key={i}
          ref={refCb}
          data-block-idx={i}
          className="text-[0.95rem] leading-relaxed text-neutral-400 mb-4"
        >
          {block.text}
        </p>
      );
    case "list":
      return (
        <ul
          key={i}
          ref={refCb}
          data-block-idx={i}
          className="list-disc pl-6 mb-4 space-y-2"
        >
          {block.items.map((item, j) => (
            <li
              key={j}
              className="text-[0.95rem] leading-relaxed text-neutral-400"
            >
              {item}
            </li>
          ))}
        </ul>
      );
  }
}

const BAR_WIDTH: Record<Block["type"], number> = {
  title: 36,
  h2: 28,
  h3: 20,
  p: 14,
  list: 14,
};

const BAR_DIM = "bg-neutral-600";

const LABEL_SIZE: Record<Block["type"], string> = {
  title: "text-[11px] text-neutral-100 font-medium",
  h2: "text-[10px] text-neutral-200",
  h3: "text-[9px] text-neutral-300 pl-2",
  p: "text-[9px] text-neutral-500 pl-4",
  list: "text-[9px] text-neutral-500 pl-4",
};

function getBarLabel(block: Block): string {
  switch (block.type) {
    case "title":
      return block.text;
    case "h2":
      return block.text;
    case "h3":
      return block.text;
    case "p":
      return block.text.length > 50
        ? block.text.slice(0, 50) + "\u2026"
        : block.text;
    case "list":
      return `List (${block.items.length} items)`;
  }
}

const STATUS_LABEL: Record<string, string> = {
  secured: "Secured",
  unsecured: "Unsecured",
  compromised: "Unscrambled",
  new: "New Upload",
};

const DocViewerPage = () => {
  const { id, docId } = useParams<{ id: string; docId: string }>();
  const router = useRouter();
  const { setSegment, setAction } = useBreadcrumb();

  const [content, setContent] = useState<Block[]>([]);
  const [rawMarkdown, setRawMarkdown] = useState<string | null>(null);
  const [item, setItem] = useState<DocItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const [sidebarHovered, setSidebarHovered] = useState(false);
  const [cardHovered, setCardHovered] = useState(false);
  const [transitioning, setTransitioning] = useState(false);
  const [transProgress, setTransProgress] = useState(0);
  const [activeIdx, setActiveIdx] = useState(0);
  const blockRefs = useRef<Record<number, HTMLElement | null>>({});
  const scrollRef = useRef<HTMLDivElement>(null);
  const TRANS_TOTAL = 3200;

  useEffect(() => {
    fetch(`/api/vaults/${id}`)
      .then((r) => r.json())
      .then((vault) => {
        setSegment({
          vaultId: id,
          vaultName: vault.name,
          docName: vault.items?.[Number(docId)]?.name ?? `Document ${docId}`,
        });
      });
  }, [id, docId, setSegment]);

  useEffect(() => {
    setAction(
      <button
        onClick={() => setConfirmOpen(true)}
        className="flex items-center gap-2 px-4 py-1.5 bg-neutral-900 border border-amber-500/40 text-amber-400 text-xs font-mono tracking-[0.15em] uppercase cursor-pointer hover:border-amber-400 hover:text-amber-300 transition-colors"
      >
        <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
        DELETE
      </button>,
    );
    return () => setAction(null);
  }, [setAction]);

  useEffect(() => {
    fetch(`/api/vaults/${id}/items/${docId}`)
      .then((r) => r.json())
      .then((data) => {
        setItem(data.item);
        if (data.markdown) {
          setRawMarkdown(data.markdown);
          setContent([]);
        } else {
          setRawMarkdown(null);
          setContent(data.content ?? []);
        }
        setLoading(false);
      });
  }, [id, docId]);

  useEffect(() => {
    const container = scrollRef.current;
    if (!container) return;

    const updateActive = () => {
      const top = container.scrollTop;
      let closest = 0;
      let closestDist = Infinity;
      for (const [key, el] of Object.entries(blockRefs.current)) {
        if (!el) continue;
        const dist = Math.abs(el.offsetTop - top);
        if (dist < closestDist) {
          closestDist = dist;
          closest = Number(key);
        }
      }
      setActiveIdx(closest);
    };

    updateActive();
    container.addEventListener("scroll", updateActive, { passive: true });
    return () => container.removeEventListener("scroll", updateActive);
  }, [content]);

  const handleBarClick = useCallback((idx: number) => {
    const el = blockRefs.current[idx];
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  const isMarkdown = rawMarkdown !== null;

  const mdComponents = useMemo<Components>(
    () => ({
      h1: ({ children }) => (
        <h1 className="text-[2.25rem] leading-tight font-bold text-neutral-50 mb-6">
          {children}
        </h1>
      ),
      h2: ({ children }) => (
        <h2 className="text-2xl font-semibold text-neutral-50 mt-10 mb-3">
          {children}
        </h2>
      ),
      h3: ({ children }) => (
        <h3 className="text-lg font-semibold text-neutral-200 mt-7 mb-2">
          {children}
        </h3>
      ),
      h4: ({ children }) => (
        <h4 className="text-base font-semibold text-neutral-300 mt-5 mb-1">
          {children}
        </h4>
      ),
      p: ({ children }) => (
        <p className="text-[0.95rem] leading-relaxed text-neutral-400 mb-4">
          {children}
        </p>
      ),
      ul: ({ children }) => (
        <ul className="list-disc pl-6 mb-4 space-y-2">{children}</ul>
      ),
      ol: ({ children }) => (
        <ol className="list-decimal pl-6 mb-4 space-y-2">{children}</ol>
      ),
      li: ({ children }) => (
        <li className="text-[0.95rem] leading-relaxed text-neutral-400">
          {children}
        </li>
      ),
      a: ({ href, children }) => (
        <a
          href={href}
          className="text-blue-400 hover:text-blue-300 underline"
          target="_blank"
          rel="noopener noreferrer"
        >
          {children}
        </a>
      ),
      blockquote: ({ children }) => (
        <blockquote className="border-l-2 border-neutral-600 pl-4 my-4 text-neutral-500 italic">
          {children}
        </blockquote>
      ),
      code: ({ children, className }) => {
        const isBlock = className?.startsWith("language-");
        if (isBlock) {
          return (
            <code
              className={`block bg-neutral-800 rounded px-4 py-3 my-4 text-sm text-neutral-300 overflow-x-auto font-mono whitespace-pre ${className}`}
            >
              {children}
            </code>
          );
        }
        return (
          <code className="bg-neutral-800 rounded px-1.5 py-0.5 text-sm text-neutral-300 font-mono">
            {children}
          </code>
        );
      },
      pre: ({ children }) => <pre className="my-4">{children}</pre>,
      hr: () => <hr className="border-neutral-700 my-8" />,
      table: ({ children }) => (
        <div className="overflow-x-auto my-4">
          <table className="min-w-full text-sm text-neutral-400">
            {children}
          </table>
        </div>
      ),
      thead: ({ children }) => (
        <thead className="border-b border-neutral-600 text-neutral-300">
          {children}
        </thead>
      ),
      th: ({ children }) => (
        <th className="px-3 py-2 text-left font-semibold">{children}</th>
      ),
      td: ({ children }) => (
        <td className="px-3 py-2 border-b border-neutral-800">{children}</td>
      ),
      strong: ({ children }) => (
        <strong className="text-neutral-200 font-semibold">{children}</strong>
      ),
      em: ({ children }) => <em className="text-neutral-300">{children}</em>,
    }),
    [],
  );

  const handleDelete = useCallback(async () => {
    setConfirmOpen(false);
    const name = item?.name ?? "Document";
    await fetch(`/api/vaults/${id}/items/${docId}`, { method: "DELETE" });
    router.push(
      `/vault/${id}?deletedIdx=${docId}&deletedName=${encodeURIComponent(name)}`,
    );
  }, [id, docId, router, item]);

  useEffect(() => {
    if (!transitioning) return;
    let alive = true;
    let prog = 0;

    const interval = setInterval(() => {
      if (!alive) return;
      prog = Math.min(prog + Math.floor(Math.random() * 80) + 20, TRANS_TOTAL);
      setTransProgress(prog);

      if (prog >= TRANS_TOTAL) {
        clearInterval(interval);
        setTimeout(() => {
          if (alive)
            router.push(
              item?.docFile ? `/core?docId=${item.docFile}` : "/core",
            );
        }, 400);
      }
    }, 50);

    return () => {
      alive = false;
      clearInterval(interval);
    };
  }, [transitioning, router, TRANS_TOTAL, item?.docFile]);

  const transTopNum = Math.floor((transProgress / TRANS_TOTAL) * 47);
  const transBotNum = Math.floor((transProgress / TRANS_TOTAL) * 12);

  if (loading) {
    return (
      <div className="w-full h-full flex items-center justify-center">
        <span className="text-neutral-500 text-xs tracking-[0.2em] font-mono">
          LOADING...
        </span>
      </div>
    );
  }

  return (
    <>
      <div className="w-full h-full flex">
        {/* Left sidebar: Micropic */}
        <div className="w-64 shrink-0 flex flex-col items-center pt-10 px-6">
          {item && (
            <>
              <div className="flex items-center gap-2 mb-2 self-start">
                <div
                  className="h-1.5 w-1.5 rounded-full"
                  style={{
                    backgroundColor:
                      item.status === "compromised"
                        ? "rgb(220,60,60)"
                        : item.status === "new"
                          ? "rgb(163,230,53)"
                          : item.status === "secured"
                            ? "rgb(200,200,200)"
                            : "rgb(115,115,115)",
                  }}
                />
                <span className="text-[9px] tracking-[0.2em] font-mono uppercase text-neutral-400">
                  {STATUS_LABEL[item.status] ?? item.status}
                </span>
              </div>

              <div
                className="flex shadow-2xl w-full cursor-pointer"
                onClick={() => setTransitioning(true)}
                onMouseEnter={() => setCardHovered(true)}
                onMouseLeave={() => setCardHovered(false)}
              >
                <div
                  className="bg-white flex flex-col justify-between p-4 flex-1"
                  style={{ height: 90 }}
                >
                  <span className="text-[7px] tracking-[0.2em] text-neutral-400 font-mono uppercase">
                    {`INSTA_${String(item.code).padStart(2, "0")}_STG01-1`}
                  </span>
                  <span className="text-2xl font-medium text-neutral-900 leading-tight">
                    Secure
                  </span>
                </div>
                <div
                  className="bg-white flex flex-col justify-between p-4 border-l border-neutral-200 overflow-hidden"
                  style={{ width: 90, height: 90 }}
                >
                  <span className="text-[7px] tracking-[0.2em] text-neutral-400 font-mono">
                    {`SGQA_RF_${item.code}`}
                  </span>
                  <div
                    className="relative overflow-hidden"
                    style={{ height: 36 }}
                  >
                    <span
                      className="absolute bottom-0 left-1 text-3xl font-medium text-neutral-900 leading-none"
                      style={{
                        transform: cardHovered
                          ? "translateX(200%)"
                          : "translateX(0)",
                        transition:
                          "transform 500ms cubic-bezier(0.16, 1, 0.3, 1)",
                      }}
                    >
                      &#8594;
                    </span>
                    <span
                      className="absolute bottom-0 left-1 text-3xl font-medium text-neutral-900 leading-none"
                      style={{
                        transform: cardHovered
                          ? "translateX(0)"
                          : "translateX(-200%)",
                        transition:
                          "transform 500ms cubic-bezier(0.16, 1, 0.3, 1)",
                      }}
                    >
                      &#8594;
                    </span>
                  </div>
                </div>
              </div>

              <div className="relative w-full mt-6 p-3">
                <span className="absolute top-0 left-0 w-3 h-3 border-t border-l border-neutral-500" />
                <span className="absolute bottom-0 right-0 w-3 h-3 border-b border-r border-neutral-500" />
                <div className="space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-[8px] font-mono tracking-[0.15em] text-neutral-600">
                      STATUS
                    </span>
                    <span className="text-[8px] font-mono tracking-[0.15em] text-neutral-400">
                      {item.status.toUpperCase()}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[8px] font-mono tracking-[0.15em] text-neutral-600">
                      CODE
                    </span>
                    <span className="text-[8px] font-mono tracking-[0.15em] text-neutral-400">
                      {item.code}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[8px] font-mono tracking-[0.15em] text-neutral-600">
                      CATEGORY
                    </span>
                    <span className="text-[8px] font-mono tracking-[0.15em] text-neutral-400">
                      {item.category.toUpperCase()}
                    </span>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Center: Document */}
        <div
          ref={scrollRef}
          className="flex-1 min-w-0 overflow-y-auto scrollbar-hide py-10 px-12"
        >
          <div className="max-w-2xl mx-auto">
            {isMarkdown ? (
              <ReactMarkdown
                remarkPlugins={[remarkGfm]}
                components={mdComponents}
              >
                {rawMarkdown}
              </ReactMarkdown>
            ) : (
              // eslint-disable-next-line react-compiler/react-compiler, react-hooks/refs
              content.map((block, i) => renderBlock(block, i, blockRefs))
            )}
          </div>
        </div>

        {/* Right sidebar: Mini navbar (block-based docs only) */}
        {!isMarkdown && (
          <div
            className="relative shrink-0 w-16"
            onMouseEnter={() => setSidebarHovered(true)}
            onMouseLeave={() => setSidebarHovered(false)}
          >
            <div className="flex flex-col items-end pt-10 pr-4 gap-[6px]">
              {content.map((block, i) => (
                <div
                  key={i}
                  className={`h-[2px] transition-all duration-150 ${
                    i === activeIdx
                      ? "bg-neutral-50 shadow-[0_0_6px_rgba(255,255,255,0.4)]"
                      : BAR_DIM
                  }`}
                  style={{ width: BAR_WIDTH[block.type] }}
                />
              ))}
            </div>

            <div
              className={`absolute top-0 right-0 h-full bg-neutral-800/95 backdrop-blur-sm pt-10 pr-4 pl-5 flex flex-col gap-1 transition-all duration-100 ease-out overflow-hidden ${
                sidebarHovered
                  ? "opacity-100 translate-x-0"
                  : "opacity-0 translate-x-full pointer-events-none"
              }`}
            >
              {content.map((block, i) => (
                <span
                  key={i}
                  className={`font-mono tracking-wider whitespace-nowrap cursor-pointer ${LABEL_SIZE[block.type]} ${
                    i === activeIdx ? "!text-neutral-50" : ""
                  }`}
                  onClick={() => handleBarClick(i)}
                >
                  {getBarLabel(block)}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {transitioning && (
        <>
          <style>{`
            @keyframes secBlink {
              0%, 100% { opacity: 1; }
              50% { opacity: 0.2; }
            }
          `}</style>
          <div className="fixed inset-0 z-50 bg-neutral-800 flex items-center justify-center animate-[fadeIn_300ms_ease-out]">
            <div className="w-[560px] h-[360px] bg-neutral-320 flex flex-col p-2">
              <div className="bg-neutral-50 text-sm py-2 px-4 w-fit flex space-x-2 items-center">
                <div
                  className="w-2 h-2 bg-neutral-950 rounded-full"
                  style={{ animation: "secBlink 2s ease-in-out infinite" }}
                />
                <span className="text-neutral-950">PREPARING ENVIRONMENT</span>
              </div>
              <div className="flex-1 w-full flex justify-center items-center text-center">
                <h2 className="text-7xl font-unique text-neutral-950">ENV</h2>
              </div>
              <div className="h-18 w-full flex space-x-2">
                <div className="w-7/8 h-full bg-neutral-200">
                  <div
                    className="h-full bg-neutral-50 p-2 flex flex-col transition-[width] duration-100 ease-linear"
                    style={{ width: `${(transProgress / TRANS_TOTAL) * 100}%` }}
                  >
                    <h3 className="text-3xl text-neutral-900">
                      {Math.floor((transProgress / TRANS_TOTAL) * 100)}%
                    </h3>
                    <p className="text-xs text-neutral-900">
                      {transProgress}/{TRANS_TOTAL}
                    </p>
                  </div>
                </div>
                <div className="flex-1 h-full flex flex-col">
                  <div className="w-full h-2/3 text-sm items-center p-1 bg-neutral-50 flex flex-col text-neutral-900">
                    <span>{transTopNum}</span>
                    <span className="border-neutral-300 w-1/2 border"></span>
                    <span>{transBotNum}</span>
                  </div>
                  <div className="w-full h-1/3 bg-neutral-950 text-neutral-50 text-center tracking-tight">
                    ONI
                  </div>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title="Delete Document"
        message={`Are you sure you want to delete "${item?.name ?? "this document"}"? This action cannot be undone.`}
        confirmLabel="DELETE"
        onConfirm={handleDelete}
        onCancel={() => setConfirmOpen(false)}
      />
    </>
  );
};

export default DocViewerPage;
