import { Moon, Sun } from "lucide-react";
import { IconButton } from "@radix-ui/themes";
import { useTheme } from "../contexts/ThemeContext";

function ThemeToggle() {
  const { isDark, toggleTheme } = useTheme();

  return (
    <IconButton
      type="button"
      variant="ghost"
      color="gray"
      onClick={toggleTheme}
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
    >
      {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </IconButton>
  );
}

export default ThemeToggle;
