"use client";

import { useRef, useState } from "react";
import s from "./demo.module.css";

export function PublicDemoPlayer() {
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);

  const toggle = () => {
    const element = video.current;
    if (!element) return;
    if (element.paused) {
      if (ended) element.currentTime = 0;
      void element.play();
    } else {
      element.pause();
    }
  };

  return (
    <div className={s.player}>
      <video
        ref={video}
        className={s.video}
        poster="/demo/aula-barat-poster.jpg"
        controls
        playsInline
        preload="metadata"
        onPlay={() => {
          setPlaying(true);
          setEnded(false);
        }}
        onPause={() => setPlaying(false)}
        onEnded={() => {
          setPlaying(false);
          setEnded(true);
        }}
      >
        <source src="/demo/aula-barat-demo.mp4" type="video/mp4" />
        Browser Anda tidak mendukung video.
      </video>
      <div className={s.controls}>
        <button type="button" className={s.playButton} onClick={toggle}>
          {playing ? "Jeda demo" : ended ? "Putar ulang" : "Jalankan demo"}
        </button>
        <span className={s.hint}>Rekaman 16 detik dengan kotak slot dari model ONNX.</span>
      </div>
    </div>
  );
}
