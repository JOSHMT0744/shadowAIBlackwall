import { Controller } from "@hotwired/stimulus";
import * as d3 from "d3";

export default class extends Controller {
  static targets = [
    "modal",
    "layout",
    "redactedText",
    "adversaryView",
    "scramblerThoughts",
    "descramblerThoughts",
    "privacyScore",
    "utilityScore",
    "combinedScore",
    "pulse",
    "scramblerPromptPane",
    "descramblerPromptPane",
    "scramblerPrompt",
    "descramblerPrompt",
    "graphContainer",
    "graphSvg",
  ];
  static values = { wsUrl: String, elevenLabsKey: String };

  connect() {
    this.uploadedText = "";
    this.socket = null;
    this.audioContext = null;
    this.analyser = null;
    this.initGraph();
    console.log("Arena Online. Awaiting protocol initialization.");
  }

  toggleScramblerPrompt() {
    this.scramblerPromptPaneTarget.classList.toggle("-translate-x-full");
    this.scramblerPromptPaneTarget.classList.toggle(
      "shadow-[0_0_50px_rgba(0,243,255,0.3)]",
    );
  }

  toggleDescramblerPrompt() {
    this.descramblerPromptPaneTarget.classList.toggle("translate-x-full");
    this.descramblerPromptPaneTarget.classList.toggle(
      "shadow-[0_0_50px_rgba(255,76,0,0.3)]",
    );
  }

  handleFileUpload(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => (this.uploadedText = e.target.result);
    reader.readAsText(file);
  }

  useDemoFile() {
    this.uploadedText =
      "John Doe (born Jan 1, 1980) lives in New York. His SSN is 000-00-0000. He works at Google.";
    this.appendThought(this.scramblerThoughtsTarget, "DEMO_DATA_LOADED");
  }

  startRedaction() {
    if (!this.uploadedText) {
      alert("Source required.");
      return;
    }
    this.modalTarget.classList.add("opacity-0");
    setTimeout(() => this.modalTarget.classList.add("hidden"), 500);
    this.layoutTarget.classList.remove("opacity-20");
    this.initWebSocket();
  }

  initWebSocket() {
    this.socket = new WebSocket(this.wsUrlValue);
    this.socket.onopen = () => {
      this.socket.send(
        JSON.stringify({
          text: this.uploadedText,
          max_iterations: 3,
          framework: "HIPAA",
        }),
      );
    };
    this.socket.onmessage = (event) =>
      this.processUpdate(JSON.parse(event.data));
  }

  initGraph() {
    const width = this.graphContainerTarget.clientWidth || 400;
    const height = this.graphContainerTarget.clientHeight || 300;
    this.svg = d3.select(this.graphSvgTarget);
    this.svg.selectAll("*").remove();

    this.nodes = [
      {
        id: "scrambler",
        name: "SCRAMBLER",
        x: width * 0.2,
        y: height * 0.5,
        color: "#00f3ff",
      },
      {
        id: "supervisor",
        name: "SUPERVISOR",
        x: width * 0.5,
        y: height * 0.5,
        color: "#ffffff",
      },
      {
        id: "descrambler",
        name: "DESCRAMBLER",
        x: width * 0.8,
        y: height * 0.5,
        color: "#ff4c00",
      },
    ];
    this.links = [
      { source: "scrambler", target: "supervisor" },
      { source: "supervisor", target: "descrambler" },
    ];

    this.svg
      .selectAll("line")
      .data(this.links)
      .enter()
      .append("line")
      .attr("x1", (d) => this.nodes.find((n) => n.id === d.source).x)
      .attr("y1", (d) => this.nodes.find((n) => n.id === d.source).y)
      .attr("x2", (d) => this.nodes.find((n) => n.id === d.target).x)
      .attr("y2", (d) => this.nodes.find((n) => n.id === d.target).y)
      .attr("stroke", "#333")
      .attr("stroke-width", 2)
      .attr("stroke-dasharray", "5,5")
      .attr("class", "link");

    this.svg
      .selectAll("circle")
      .data(this.nodes)
      .enter()
      .append("circle")
      .attr("cx", (d) => d.x)
      .attr("cy", (d) => d.y)
      .attr("r", 15)
      .attr("fill", "#000")
      .attr("stroke", (d) => d.color)
      .attr("stroke-width", 2)
      .attr("class", "node");

    this.svg
      .selectAll("text")
      .data(this.nodes)
      .enter()
      .append("text")
      .attr("x", (d) => d.x)
      .attr("y", (d) => d.y + 35)
      .attr("text-anchor", "middle")
      .attr("fill", (d) => d.color)
      .attr("font-size", "9px")
      .text((d) => d.name);
  }

  updateGraph(qScore) {
    const color = qScore > 0.5 ? "#00f3ff" : "#ff4c00";
    this.svg
      .selectAll(".link")
      .transition()
      .duration(500)
      .attr("stroke", color)
      .attr("stroke-width", 1 + (1 - qScore) * 4);
    this.svg
      .selectAll(".node")
      .transition()
      .duration(500)
      .attr("r", (d) => (d.id === "supervisor" ? 22 : 12))
      .attr("stroke", color);
  }

  async playCommentary(text) {
    if (!this.elevenLabsKeyValue || !text) return;

    try {
      const response = await fetch(
        "https://api.elevenlabs.io/v1/text-to-speech/21m00Tcm4TlvDq8ikWAM",
        {
          method: "POST",
          headers: {
            "xi-api-key": this.elevenLabsKeyValue,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ text, model_id: "eleven_monolingual_v1" }),
        },
      );

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const audio = new Audio(url);

      this.visualizeAudio(audio);
      audio.play();
    } catch (e) {
      console.error("ElevenLabs Error", e);
    }
  }

  visualizeAudio(audio) {
    if (!this.audioContext) {
      this.audioContext = new (
        window.AudioContext || window.webkitAudioContext
      )();
      this.analyser = this.audioContext.createAnalyser();
    }

    const source = this.audioContext.createMediaElementSource(audio);
    source.connect(this.analyser);
    this.analyser.connect(this.audioContext.destination);

    const dataArray = new Uint8Array(this.analyser.frequencyBinCount);
    const animate = () => {
      if (audio.paused) return;
      requestAnimationFrame(animate);
      this.analyser.getByteFrequencyData(dataArray);
      const average = dataArray.reduce((a, b) => a + b) / dataArray.length;
      const scale = 1 + average / 128;
      const glow = average / 2; // Intensity-shift glow

      this.pulseTarget.style.transform = `scale(${scale})`;
      this.pulseTarget.style.boxShadow = `0 0 ${glow}px var(--glow-color, #00f3ff)`;
    };
    animate();
  }

  processUpdate(data) {
    if (data._status === "COMPLETED") {
      this.appendThought(this.scramblerThoughtsTarget, "PROTOCOL_TERMINATED");
      return;
    }

    if (data.privacy_score !== null)
      this.privacyScoreTarget.innerText =
        (data.privacy_score * 100).toFixed(0) + "%";
    if (data.utility_score !== null)
      this.utilityScoreTarget.innerText =
        (data.utility_score * 100).toFixed(0) + "%";

    if (data.combined_score !== null) {
      this.combinedScoreTarget.innerText = data.combined_score.toFixed(2);
      this.updateGraph(data.combined_score);
      const colorClass =
        data.combined_score < 0.5 ? "border-cyber-orange" : "border-cyber-blue";
      this.pulseTarget.className = `w-32 h-32 rounded-full border-2 transition-colors duration-500 flex items-center justify-center ${colorClass}`;
    }

    if (data.redacted_text) {
      if (data.redaction_manifest && data.redaction_manifest.length > 0) {
        this.redactedTextTarget.innerHTML = this.scrambleEntities(
          data.redacted_text,
          data.redaction_manifest,
          false,
        );
        this.adversaryViewTarget.innerHTML = this.scrambleEntities(
          data.redacted_text,
          data.redaction_manifest,
          true,
        );
      } else {
        this.redactedTextTarget.innerText = data.redacted_text;
        this.adversaryViewTarget.innerText = data.redacted_text;
      }
    }

    if (
      data.supervisor_feedback &&
      data.supervisor_feedback !== this.lastFeedback
    ) {
      this.playCommentary(data.supervisor_feedback);
      this.lastFeedback = data.supervisor_feedback;
      this.appendThought(
        this.scramblerThoughtsTarget,
        "SUPERVISOR: " + data.supervisor_feedback,
      );
    }

    if (data._source_node === "descrambler") {
      this.appendThought(
        this.descramblerThoughtsTarget,
        "ANALYZING_WEAKNESSES",
      );
    }
  }

  scrambleEntities(text, manifest, isAdversary) {
    let html = text;
    // Sort manifest by length of redacted string descending to avoid partial matches
    const sortedManifest = [...manifest].sort(
      (a, b) => b.redacted.length - a.redacted.length,
    );

    sortedManifest.forEach((entry) => {
      const escapedRedacted = entry.redacted.replace(
        /[.*+?^${}()|[\]\\]/g,
        "\\$&",
      );
      const regex = new RegExp(`\\b${escapedRedacted}\\b`, "g");

      const colorClass = isAdversary
        ? "scramble-span cracked"
        : "scramble-span";
      const replacement = `
        <span class="${colorClass}" 
              data-controller="scramble-text" 
              data-scramble-text-target-value="${entry.redacted}"
              data-scramble-text-active-value="true">
          ${entry.redacted}
        </span>`;

      html = html.replace(regex, replacement);
    });

    return html;
  }

  appendThought(target, text) {
    const div = document.createElement("div");
    div.classList.add(
      "mb-1",
      "border-l-2",
      "border-current",
      "pl-2",
      "animate-pulse",
    );
    div.innerText = `[${new Date().toLocaleTimeString([], { hour12: false })}] ${text}`;
    target.prepend(div);
    setTimeout(() => div.classList.remove("animate-pulse"), 2000);
  }
}
