"use strict";

// A small local generator. The caller supplies IDs and timestamps.
const LOG_MESSAGES = {
  INFO: ["Request completed in {n} ms", "Worker {n} finished processing a batch", "Cache refresh completed for segment {n}", "Job {n} scheduled successfully", "Service instance {n} started"],
  WARN: ["Queue depth reached {n} items", "Response time exceeded {n} ms", "Retry scheduled for job {n}", "Worker pool nearing capacity at {n}%"],
  ERROR: ["Job {n} could not complete", "Upstream request timed out after {n} ms", "Batch {n} failed to process", "Service instance {n} reported an error"],
  DEBUG: ["Processed batch of {n} records", "Worker {n} picked up a task", "Calculated result in {n} ms", "Queue checkpoint at position {n}"]
};
const LEVELS = ["INFO", "INFO", "INFO", "INFO", "INFO", "WARN", "WARN", "ERROR", "DEBUG", "DEBUG"];

function formatLogTime(date) {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function generateLog(id, date = new Date()) {
  const level = LEVELS[Math.floor(Math.random() * LEVELS.length)];
  const messages = LOG_MESSAGES[level];
  const template = messages[Math.floor(Math.random() * messages.length)];
  const number = 1 + Math.floor(Math.random() * 950);
  return { id, timestamp: formatLogTime(date), level, message: template.replace("{n}", String(number)) };
}