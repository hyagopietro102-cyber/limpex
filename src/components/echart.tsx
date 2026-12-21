"use client";
import { useEffect, useRef, useState } from "react";
import type { ECharts, EChartsOption } from "echarts";

export function EChart({
  option,
  label,
  height = 290,
}: {
  option: EChartsOption;
  label: string;
  height?: number;
}) {
  const container = useRef<HTMLDivElement>(null);
  const chart = useRef<ECharts | null>(null);
  const latest = useRef(option);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  useEffect(() => {
    latest.current = option;
    chart.current?.setOption(option, true);
  }, [option]);
  useEffect(() => {
    let cancelled = false;
    let observer: ResizeObserver | undefined;
    import("echarts")
      .then((echarts) => {
        if (cancelled || !container.current) return;
        const instance = echarts.init(container.current, undefined, {
          renderer: "canvas",
        });
        chart.current = instance;
        instance.setOption(latest.current);
        observer = new ResizeObserver(() => instance.resize());
        observer.observe(container.current);
        setStatus("ready");
      })
      .catch(() => {
        if (!cancelled) setStatus("error");
      });
    return () => {
      cancelled = true;
      observer?.disconnect();
      chart.current?.dispose();
      chart.current = null;
    };
  }, []);
  return (
    <div className="chart-frame" style={{ height }}>
      <div ref={container} className="echart" role="img" aria-label={label} />
      {status !== "ready" && (
        <div
          className="chart-loading"
          role={status === "error" ? "alert" : "status"}
        >
          {status === "loading"
            ? "Carregando gráfico…"
            : "Não foi possível carregar o gráfico."}
        </div>
      )}
    </div>
  );
}
