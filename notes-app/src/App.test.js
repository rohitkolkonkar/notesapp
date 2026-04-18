import { render, screen } from "@testing-library/react";
import { ThemeProvider } from "./context/ThemeContext";

jest.mock("./components/NoteRichEditor", () => ({
  NoteRichEditor: ({ placeholder }) => <div data-testid="rich-editor">{placeholder}</div>,
}));

import App from "./App";

test("renders notes app heading", () => {
  render(
    <ThemeProvider>
      <App />
    </ThemeProvider>
  );
  const headingElement = screen.getByRole("heading", { name: /notes/i });
  expect(headingElement).toBeInTheDocument();
});
