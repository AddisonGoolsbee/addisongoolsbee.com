import { message, messageVisible } from "../utils/message";

export default function Message() {
  return (
    <div
      data-testid="message"
      class="message-dock"
      style={{ opacity: messageVisible() ? 1 : 0, transition: "opacity 0.3s" }}
      role="status"
      aria-live="polite"
    >
      <div class="message">{message()}</div>
    </div>
  );
}
