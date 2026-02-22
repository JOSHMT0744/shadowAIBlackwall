"use client";

import React, { useState, useEffect, useRef } from "react";

const TOTAL = 3200;

const page = () => {
  const [progress, setProgress] = useState(0);
  const [topNum, setTopNum] = useState(0);
  const [botNum, setBotNum] = useState(0);
  const progressRef = useRef(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setProgress((prev) => {
        if (prev >= TOTAL) {
          clearInterval(interval);
          return TOTAL;
        }
        const increment = Math.floor(Math.random() * 18) + 3;
        const next = Math.min(prev + increment, TOTAL);
        progressRef.current = next;
        return next;
      });
    }, 50);

    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const ratio = progress / TOTAL;
    setTopNum(Math.floor(ratio * 47));
    setBotNum(Math.floor(ratio * 12));
  }, [progress]);

  return (
    <>
      <style>{`
        @keyframes blink {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.2; }
        }
      `}</style>
      <div className="bg-neutral-800 w-full h-screen p-16 space-y-6">
        <div className="h-1/2 w-full flex space-x-4">
          <div className="w-1/3 cursor-pointer h-full bg-neutral-900 border border-neutral-600 flex flex-col p-2">
            <div className="flex-1 w-full flex flex-col justify-center items-center">
              <h2 className="text-5xl font-unique text-lime-400">Fake Name</h2>
            </div>
            <div className="flex flex-col gap-1">
              <p className="text-xs text-neutral-300 tracking-wider">
                Data Objects
              </p>
              <div className="h-18 w-full flex space-x-2">
                <div className="w-full h-full bg-neutral-200">
                  <div className="h-full w-full bg-neutral-50 justify-center p-2 flex flex-col">
                    <h3 className="text-5xl text-neutral-900">122</h3>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div className="w-1/3 cursor-pointer h-full bg-neutral-320 flex flex-col p-2">
            <div className="bg-neutral-50 text-sm py-2 px-4 w-fit flex space-x-2 items-center">
              <div
                className="w-2 h-2 bg-neutral-950 rounded-full"
                style={{ animation: "blink 2s ease-in-out infinite" }}
              />
              <span>ACTIVE SIMULATION</span>
            </div>

            <div className="flex-1 w-full flex justify-center items-center text-center">
              <h2 className="text-7xl font-unique">SIM</h2>
            </div>
            <div className="h-18 w-full flex space-x-2">
              <div className="w-7/8 h-full bg-neutral-200">
                <div
                  className="h-full bg-neutral-50 p-2 flex flex-col transition-[width] duration-100 ease-linear"
                  style={{ width: `${(progress / TOTAL) * 100}%` }}
                >
                  <h3 className="text-3xl">{Math.floor(progress / TOTAL * 100)}%</h3>
                  <p className="text-xs">{progress}/{TOTAL}</p>
                </div>
              </div>
              <div className="flex-1 h-full  flex flex-col">
                <div className="w-full h-2/3 text-sm items-center p-1 bg-neutral-50 flex flex-col">
                  <span>{topNum}</span>
                  <span className="border-neutral-300 w-1/2 border"></span>
                  <span>{botNum}</span>
                </div>
                <div className="w-full h-1/3 bg-neutral-950 text-neutral-50 text-center tracking-tight">
                  ONI
                </div>
              </div>
            </div>
          </div>
          <div className="w-1/3 h-full relative overflow-hidden opacity-50">
            <div className="absolute inset-0 w-full h-full z-10 flex items-end p-4 px-8">
              <div className="w-full py-4 bg-neutral-800 border border-neutral-600 text-neutral-500 text-2xl flex items-center justify-center">
                Offline
              </div>
            </div>
            <div
              className="absolute inset-0"
              style={{
                background:
                  "linear-gradient(to bottom left, transparent calc(50% - 0.75px), rgb(82,82,82) calc(50% - 0.75px), rgb(82,82,82) calc(50% + 0.75px), transparent calc(50% + 0.75px))",
              }}
            />
            <div className="absolute top-0 left-0 w-3 h-3 bg-neutral-600" />
            <div className="absolute bottom-0 right-0 w-3 h-3 bg-neutral-600" />
          </div>
        </div>
        <div className="h-1/2 w-full flex space-x-4">
          <div className="w-1/3 h-full relative overflow-hidden opacity-50">
            <div className="absolute inset-0 w-full h-full z-10 flex items-end p-4 px-8">
              <div className="w-full py-4 bg-neutral-800 border border-neutral-600 text-neutral-500 text-2xl flex items-center justify-center">
                Offline
              </div>
            </div>
            <div
              className="absolute inset-0"
              style={{
                background:
                  "linear-gradient(to bottom left, transparent calc(50% - 0.75px), rgb(82,82,82) calc(50% - 0.75px), rgb(82,82,82) calc(50% + 0.75px), transparent calc(50% + 0.75px))",
              }}
            />
            <div className="absolute top-0 left-0 w-3 h-3 bg-neutral-600" />
            <div className="absolute bottom-0 right-0 w-3 h-3 bg-neutral-600" />
          </div>
          <div className="w-1/3 h-full relative overflow-hidden opacity-50">
            <div className="absolute inset-0 w-full h-full z-10 flex items-end p-4 px-8">
              <div className="w-full py-4 bg-neutral-800 border border-neutral-600 text-neutral-500 text-2xl flex items-center justify-center">
                Offline
              </div>
            </div>
            <div
              className="absolute inset-0"
              style={{
                background:
                  "linear-gradient(to bottom left, transparent calc(50% - 0.75px), rgb(82,82,82) calc(50% - 0.75px), rgb(82,82,82) calc(50% + 0.75px), transparent calc(50% + 0.75px))",
              }}
            />
            <div className="absolute top-0 left-0 w-3 h-3 bg-neutral-600" />
            <div className="absolute bottom-0 right-0 w-3 h-3 bg-neutral-600" />
          </div>
          <div className="w-1/3 h-full relative overflow-hidden opacity-50">
            <div className="absolute inset-0 w-full h-full z-10 flex items-end p-4 px-8">
              <div className="w-full py-4 bg-neutral-800 border border-neutral-600 text-neutral-500 text-2xl flex items-center justify-center">
                Offline
              </div>
            </div>
            <div
              className="absolute inset-0"
              style={{
                background:
                  "linear-gradient(to bottom left, transparent calc(50% - 0.75px), rgb(82,82,82) calc(50% - 0.75px), rgb(82,82,82) calc(50% + 0.75px), transparent calc(50% + 0.75px))",
              }}
            />
            <div className="absolute top-0 left-0 w-3 h-3 bg-neutral-600" />
            <div className="absolute bottom-0 right-0 w-3 h-3 bg-neutral-600" />
          </div>
        </div>
      </div>
    </>
  );
};

export default page;
