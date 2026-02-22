"use client";

import React, { useRef, useEffect, useState } from "react";

const LEFT_EXIT_NODES = 16;
const TERMINAL_NODES = 12;
const RIGHT_EXIT_NODES = 16;

const LEFT_CONNECTIONS: [number, number][] = [
  [0, 8],
  [1, 4],
  [2, 11],
  [3, 1],
  [4, 9],
  [5, 0],
  [6, 10],
  [7, 3],
  [8, 7],
  [9, 11],
  [10, 2],
  [11, 6],
  [12, 0],
  [13, 8],
  [14, 5],
  [15, 10],
];

const RIGHT_CONNECTIONS: [number, number][] = [
  [0, 9],
  [1, 3],
  [2, 11],
  [3, 1],
  [4, 7],
  [5, 0],
  [6, 10],
  [7, 4],
  [8, 8],
  [9, 2],
  [10, 6],
  [11, 11],
  [12, 1],
  [13, 9],
  [14, 5],
  [15, 7],
];

const Page = () => {
  const leftWireRef = useRef<HTMLDivElement>(null);
  const rightWireRef = useRef<HTMLDivElement>(null);
  const terminalRef = useRef<HTMLDivElement>(null);

  const [leftDims, setLeftDims] = useState({ width: 0, height: 0 });
  const [rightDims, setRightDims] = useState({ width: 0, height: 0 });
  const [leftTermOffset, setLeftTermOffset] = useState(0);
  const [rightTermOffset, setRightTermOffset] = useState(0);
  const [termHeight, setTermHeight] = useState(0);

  useEffect(() => {
    const update = () => {
      if (leftWireRef.current && rightWireRef.current && terminalRef.current) {
        const lRect = leftWireRef.current.getBoundingClientRect();
        const rRect = rightWireRef.current.getBoundingClientRect();
        const tRect = terminalRef.current.getBoundingClientRect();

        setLeftDims({ width: lRect.width, height: lRect.height });
        setRightDims({ width: rRect.width, height: rRect.height });
        setLeftTermOffset(tRect.top - lRect.top);
        setRightTermOffset(tRect.top - rRect.top);
        setTermHeight(tRect.height);
      }
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  const pad = 24;
  const termPad = 20;

  const getExitY = (i: number, total: number, areaHeight: number) =>
    pad + ((areaHeight - pad * 2) / (total - 1)) * i;

  const getTermY = (i: number, offset: number) =>
    offset + termPad + ((termHeight - termPad * 2) / (TERMINAL_NODES - 1)) * i;

  const makeCubicBezier = (
    startY: number,
    endY: number,
    W: number,
    flip: boolean,
  ) => {
    const vertDiff = Math.abs(startY - endY);
    const minBow = 50;
    const bow = vertDiff < minBow ? minBow - vertDiff : 0;

    const cp1x = W * 0.4;
    const cp2x = W * 0.6;
    const cp1y = startY - bow;
    const cp2y = endY - bow;

    if (flip) {
      return `M ${W},${startY} C ${W - cp1x},${cp1y} ${W - cp2x},${cp2y} 0,${endY}`;
    }
    return `M 0,${startY} C ${cp1x},${cp1y} ${cp2x},${cp2y} ${W},${endY}`;
  };

  const ready = leftDims.height > 0 && rightDims.height > 0 && termHeight > 0;

  return (
    <div className="w-full h-screen bg-neutral-800 flex justify-center items-center text-neutral-50">
      <div className="border-neutral-200 w-[30rem] h-3/4 border">
        <div className="inset-0 w-full h-full relative">
          <div className="bottom-4 absolute w-full flex justify-center px-4">
            <div className="bg-neutral-400 w-full h-16"></div>
          </div>
        </div>
      </div>

      <div ref={leftWireRef} className="relative h-3/4 w-[8rem] flex-shrink-0">
        {ready && (
          <svg
            className="absolute inset-0 pointer-events-none overflow-visible"
            width={leftDims.width}
            height={leftDims.height}
          >
            {LEFT_CONNECTIONS.map(([from, to], i) => (
              <path
                key={i}
                d={makeCubicBezier(
                  getExitY(from, LEFT_EXIT_NODES, leftDims.height),
                  getTermY(to, leftTermOffset),
                  leftDims.width,
                  false,
                )}
                stroke="#a3a3a3"
                strokeWidth={1}
                opacity={0.35}
                fill="none"
              />
            ))}
          </svg>
        )}
      </div>

      <div
        ref={terminalRef}
        className="border-neutral-500 bg-neutral-700 w-[16rem] rounded-xl h-132 border flex items-center justify-center flex-shrink-0"
      >
        Terminal
      </div>

      <div ref={rightWireRef} className="relative h-3/4 w-[8rem] flex-shrink-0">
        {ready && (
          <svg
            className="absolute inset-0 pointer-events-none overflow-visible"
            width={rightDims.width}
            height={rightDims.height}
          >
            {RIGHT_CONNECTIONS.map(([from, to], i) => (
              <path
                key={i}
                d={makeCubicBezier(
                  getTermY(to, rightTermOffset),
                  getExitY(from, RIGHT_EXIT_NODES, rightDims.height),
                  rightDims.width,
                  false,
                )}
                stroke="#a3a3a3"
                strokeWidth={1}
                opacity={0.35}
                fill="none"
              />
            ))}
          </svg>
        )}
      </div>

      <div className="border-neutral-500 bg-neutral-700 rounded-xl w-[30rem] h-3/4 border"></div>
    </div>
  );
};

export default Page;
