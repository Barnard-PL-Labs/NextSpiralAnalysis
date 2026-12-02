"use client";
// If anything in the spiral lab throws, show this instead of Next.js's blank
// "Application error" page, and let the researcher carry on without reloading.
import { useEffect } from "react";
import styles from "@/styles/SpiralLab.module.css";

export default function SpiralLabError({ error, reset }) {
  useEffect(() => {
    console.error("[spiral-lab]", error);
  }, [error]);

  return (
    <main className={styles.page}>
      <div className={styles.gate}>
        <h1 className={styles.title}>Spiral lab</h1>
        <p className={styles.lead}>Something went wrong on this page. Your batch list is kept; try again to carry on.</p>
        <button type="button" className={`${styles.button} ${styles.primary}`} onClick={() => reset()}>
          Try again
        </button>
      </div>
    </main>
  );
}
