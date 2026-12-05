const sandbox = (() => {
  const textarea = document.getElementById("sandbox-code");
  const output = document.getElementById("sandbox-output");
  const status = document.getElementById("sandbox-status");
  const runButton = document.getElementById("sandbox-run");
  const resetButton = document.getElementById("sandbox-reset");
  const snippetButtons = Array.from(document.querySelectorAll("[data-snippet]"));
  const readiness = document.getElementById("sandbox-readiness");
  const readinessTitle = document.getElementById("sandbox-readiness-title");
  const readinessDetail = document.getElementById("sandbox-readiness-detail");
  const keyHint = document.getElementById("sandbox-key-hint");
  let sandboxReady = false;

  const samples = {
    hello: `.needs <std>
import {print} from "uni_string" under uni;
import uni_string from "uni_string";

fn main() -> int {
    uni.print("Hello from the sandbox!\\n");
    return 0;
};`,
    dice: `.needs <std>
// Roll a six-sided die with the math Random helper.
import Random from "math";
import {print} from "uni_string" under uni;
import uni_string from "uni_string";

fn main() -> int {
    let rng = new Random();
    const int roll = rng.nextInt(6) + 1;
    uni.print(\`You rolled a {roll}!\\n\`);
    return 0;
};`,
    primes: `.needs <std>
// Print every prime up to 50 with plain loops and a helper function.
import {print} from "uni_string" under uni;
import uni_string from "uni_string";

fn isPrime(int n) -> bool {
    if n < 2 {
        return false;
    };
    for mutable int d = 2; d * d <= n; d = d + 1 {
        if n % d == 0 {
            return false;
        };
    };
    return true;
};

fn main() -> int {
    mutable int found = 0;
    for mutable int n = 2; n <= 50; n = n + 1 {
        if isPrime(n) {
            uni.print(\`{n} \`);
            found = found + 1;
        };
    };
    uni.print(\`\\n{found} primes up to 50\\n\`);
    return 0;
};`,
    queue: `.needs <std>
// A work queue on the stdlib deque: jobs run in order, and a
// priority job pushed to the front jumps the line.
import deque from "Collections/deque";
import {print} from "uni_string" under uni;
import uni_string from "uni_string";

fn main() -> int {
    let jobs = new deque::<uni_string>(8);
    jobs.push_back("write the report");
    jobs.push_back("review the pull request");
    jobs.push_back("water the plants");
    jobs.push_front("fix the build");

    mutable bool done = false;
    while !done {
        match jobs.pop_front() {
            Some(job) => uni.print(\`doing: {job}\\n\`),
            None => { done = true; }
        };
    };
    uni.print("all jobs done\\n");
    return 0;
};`,
    errors: `.needs <std>
// Errors are values: divide returns a result, and the ! operator
// bubbles a failure straight out of the caller.
import result from "Utils/result";
import {reject, resultWrapper} from "Utils/result" under res;
import {print} from "uni_string" under uni;
import uni_string from "uni_string";
import Error from "Utils/Error";

fn divide(int a, int b) -> int! {
    if b == 0 {
        return res.reject::<int>(Error("cannot divide by zero"));
    };
    return a / b;
};

fn perChunk(int total, int partitions, int chunks) -> int! {
    const int perPartition = divide(total, partitions)!;
    const int chunk = divide(perPartition, chunks)!;
    return chunk;
};

fn show(int total, int partitions, int chunks, uni_string label) {
    match perChunk(total, partitions, chunks) {
        Ok(value) => uni.print(\`{label}: {value} per chunk\\n\`),
        Err(e) => uni.print(\`{label}: {e}\\n\`)
    };
};

fn main() -> int {
    show(100, 4, 5, "even split");
    show(100, 0, 5, "zero partitions");
    return 0;
};`,
    roster: `.needs <std>
// Classes with real types: u64 ids, u32 grades, and an average
// computed from the vector's usize count.
import vector from "Collections/Vector";
import {print} from "uni_string" under uni;
import uni_string from "uni_string";

class Assignment {
    public mutable uni_string name = "";
    public mutable u32 grade = 0;

    fn init(uni_string &&name, u32 grade) -> Self {
        my.name = $name;
        my.grade = grade;
        return my;
    };
};

class Student {
    public mutable u64 id;
    public mutable uni_string name = "";
    public mutable u64 totalPoints = 0;
    public vector::<Assignment> assignments = new vector::<Assignment>();

    fn init(u64 id, uni_string &&name) -> Self {
        my.id = id;
        my.name = $name;
        return my;
    };

    fn addAssignment(Assignment &&assignment) {
        const u32 grade = assignment.grade;
        my.assignments.push_back($assignment);
        my.totalPoints = my.totalPoints + grade;
    };

    fn getAverage() -> u64 {
        const usize count = my.assignments.count();
        if count == 0 {
            return 0;
        };
        return my.totalPoints / count;
    };
};

fn main() -> int {
    let roster = new vector::<Student>();

    let ada = new Student(1, "Ada");
    ada.addAssignment(new Assignment("Homework", 95));
    ada.addAssignment(new Assignment("Quiz", 88));
    roster.push_back($ada);

    let grace = new Student(2, "Grace");
    grace.addAssignment(new Assignment("Homework", 100));
    roster.push_back($grace);

    foreach s in roster {
        uni.print(\`{s.name}: average {s.getAverage()}\\n\`);
    };
    return 0;
};`,
    async: `.needs <std>

import {print} from "uni_string" under uni;
import uni_string from "uni_string";

// An async function describes work that can pause and resume.
async fn addNumbers(const uni_string name, int first, int last) -> int {
    mutable int total = 0;

    for mutable int number = first; number <= last; number = number + 1 {
        total = total + number;
        uni.print(\`  {name}: added {number}, total = {total}. Giving another task a turn.\\n\`);

        // Pause here. The scheduler can now run another task.
        // When this task resumes, its local variables keep their values.
        yield;
    };

    uni.print(\`  {name}: finished! My answer is {total}.\\n\`);
    return total;
};

async fn main() -> int {
    uni.print("TWO TASKS, ONE SUM\\n");
    uni.print("Let's add 1 + 2 + 3 + 4 + 5 + 6.\\n");
    uni.print("Task A will add 1..3; task B will add 4..6.\\n\\n");

    // Start both tasks before waiting for either result.
    const let taskA = spawn addNumbers("A", 1, 3);
    const let taskB = spawn addNumbers("B", 4, 6);

    uni.print("Both tasks are ready. Watch them take turns:\\n");

    // Await pauses main until each task has returned its answer.
    const int answerA = await taskA;
    const int answerB = await taskB;

    uni.print(\`\\nMain: A returned {answerA}; B returned {answerB}.\\n\`);
    uni.print(\`Main: Together, that's {answerA} + {answerB} = {answerA + answerB}!\\n\`);
    return 0;
};`
  };

  const setStatus = (label, tone) => {
    if (!status) return;
    status.textContent = label;
    status.dataset.tone = tone;
  };

  const normalizeOutput = (value) => {
    if (value == null || value === "") return "(no output)";
    const text = typeof value === "string" ? value : String(value);

    return text
      .replace(/\r\n/g, "\n")
      .replace(/\r/g, "\n")
      .replace(/\\r\\n/g, "\n")
      .replace(/\\r/g, "\n")
      .replace(/\\n/g, "\n");
  };

  const setOutput = (text) => {
    if (!output) return;
    output.textContent = normalizeOutput(text);
  };

  const setControlsLocked = (locked) => {
    if (textarea) textarea.disabled = locked;
    if (runButton) runButton.disabled = locked;
    if (resetButton) resetButton.disabled = locked;
    snippetButtons.forEach((btn) => {
      btn.disabled = locked;
    });
  };

  const setReadiness = (ready, detail, tone = "pending") => {
    sandboxReady = ready;
    if (readiness) {
      readiness.dataset.ready = ready ? "true" : "false";
      readiness.dataset.tone = tone;
    }
    if (readinessTitle) {
      readinessTitle.textContent = ready ? "Sandbox ready" : "Preparing sandbox";
    }
    if (readinessDetail) readinessDetail.textContent = detail;
    setControlsLocked(!ready);
  };

  const resetSample = () => {
    if (!textarea) return;
    textarea.value = samples.hello;
    setStatus("Sample loaded", "info");
    setOutput('Click "Run code" to see stdout...');
  };

  const buildSandboxPayload = (source) => ({
    schema: "sandbox.v1",
    src: source,
  });

  // The /keys page stores the visitor's api key in this cookie when it
  // mints one; runs attach it as the X-API-Key header automatically.
  const readApiKey = () => {
    const match = document.cookie.match(/(?:^|;\s*)aflat_api_key=([^;]*)/);
    if (!match) return "";
    try {
      return decodeURIComponent(match[1]);
    } catch (e) {
      return match[1];
    }
  };

  const showKeyHint = () => {
    if (keyHint) keyHint.hidden = false;
  };

  const hideKeyHint = () => {
    if (keyHint) keyHint.hidden = true;
  };

  const keyPointerText =
    "Runs are gated by a free API key. Get one at /keys — this browser will remember it, and your runs will just work.";

  const readResponsePayload = async (response) => {
    const contentType = response.headers?.get("content-type") || "";
    if (contentType.includes("application/json")) {
      try {
        const data = await response.json();
        if (data && typeof data === "object") {
          if (typeof data.stdout === "string") return data.stdout;
          if (typeof data.output === "string") return data.output;
          if (typeof data.error === "string") return data.error;
          return JSON.stringify(data, null, 2);
        }
      } catch (err) {
        console.warn("Failed to parse JSON response", err);
      }
    }
    return response.text();
  };

  const run = async () => {
    if (!textarea || !runButton) return;
    if (!sandboxReady) {
      setStatus("Preparing", "pending");
      setOutput("The Docker sandbox image is still loading. Try again once it is ready.");
      return;
    }
    const source = textarea.value.trim();
    if (!source) {
      setStatus("Enter code first", "error");
      setOutput("No AFlat source provided.");
      return;
    }

    const apiKey = readApiKey();
    if (!apiKey) {
      showKeyHint();
      setStatus("API key needed", "error");
      setOutput(keyPointerText);
      return;
    }

    try {
      runButton.disabled = true;
      setStatus("Running...", "pending");
      setOutput("Building project inside Docker...");

      const headers = { "Content-Type": "application/json" };
      if (apiKey) headers["X-API-Key"] = apiKey;

      const response = await fetch("/sandbox/run", {
        method: "POST",
        headers,
        body: JSON.stringify(buildSandboxPayload(source))
      });

      if (response.status === 401) {
        showKeyHint();
        setStatus("API key needed", "error");
        setOutput(keyPointerText);
        return;
      }

      const text = await readResponsePayload(response);
      if (response.ok) {
        hideKeyHint();
        setStatus("Completed", "success");
        setOutput(text);
      } else {
        setStatus("Failed", "error");
        setOutput(text || "Sandbox run failed.");
      }
    } catch (err) {
      console.error(err);
      setStatus("Error", "error");
      setOutput("Unable to reach the sandbox endpoint.");
    } finally {
      if (runButton) runButton.disabled = false;
    }
  };

  const pollReadiness = async () => {
    try {
      const response = await fetch("/sandbox/ready", { headers: { "Accept": "application/json" } });
      const data = await response.json();
      const image = data && typeof data.image === "string" ? data.image : "sandbox image";
      const state = data && typeof data.status === "string" ? data.status : "preparing";

      if (data && data.ready === true) {
        setReadiness(true, `${image} is available.`, "success");
        setStatus("Ready", "success");
        return;
      }

      if (state === "error") {
        setReadiness(false, `${image} could not be prepared.`, "error");
        setStatus("Unavailable", "error");
        window.setTimeout(pollReadiness, 5000);
        return;
      }

      setReadiness(false, `${image} is still loading.`, "pending");
      setStatus("Preparing", "pending");
      window.setTimeout(pollReadiness, 2000);
    } catch (err) {
      console.warn("Failed to check sandbox readiness", err);
      setReadiness(false, "Unable to check sandbox readiness.", "error");
      setStatus("Checking", "pending");
      window.setTimeout(pollReadiness, 5000);
    }
  };

  if (snippetButtons.length && textarea) {
    snippetButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.snippet;
        if (key && samples[key]) {
          textarea.value = samples[key];
          setStatus(`Loaded ${btn.textContent}`, "info");
          setOutput("Ready to run.");
        }
      });
    });
  }

  if (resetButton) {
    resetButton.addEventListener("click", resetSample);
  }

  if (runButton) {
    runButton.addEventListener("click", (event) => {
      console.log("running sandbox");
      event.preventDefault();
      run();
    });
  }

  if (!readApiKey()) {
    showKeyHint();
  }

  setReadiness(false, "Checking Docker image readiness...", "pending");
  resetSample();
  pollReadiness();
})();

(() => {
  const toggle = document.getElementById("theme-toggle");
  if (!toggle) return;
  const sync = () => {
    const dark = document.documentElement.getAttribute("data-theme") === "dark";
    toggle.textContent = dark ? "☀" : "☾";
    toggle.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
  };
  toggle.addEventListener("click", () => {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem("aflat-theme", next);
    } catch (e) {}
    sync();
  });
  sync();
})();
