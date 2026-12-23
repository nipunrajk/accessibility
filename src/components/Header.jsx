import { useState } from "react";
import { Link as RouterLink, useNavigate } from "react-router-dom";
import { Menu, Zap, LogOut } from "lucide-react";
import { Flex, Heading, Link, IconButton, Box, Text } from "@radix-ui/themes";
import { useAuthStore } from "../stores/authStore";
import { useAnalysisContext } from "../contexts/AnalysisContext";
import ThemeToggle from "./ThemeToggle";

export function Header() {
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();
  const { isAuthenticated, user, logout } = useAuthStore();
  const isGuest = Boolean(user?.isGuest);
  const { clearAllAnalysisData } = useAnalysisContext();

  const handleLogout = async () => {
    setMenuOpen(false);
    clearAllAnalysisData();
    await logout();
    navigate("/analyzer");
  };

  return (
    <Flex
      asChild
      align="center"
      justify="between"
      p="4"
      className="sticky top-0 z-50 w-full backdrop-blur supports-[backdrop-filter]:bg-background/60"
    >
      <header>
        <Flex align="center" gap="8">
          <RouterLink
            to="/analyzer"
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              textDecoration: "none",
            }}
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-500">
              <Zap className="h-5 w-5 text-white" />
            </div>
            <Heading size="4" weight="bold" color="teal">
              FastFix
            </Heading>
          </RouterLink>

          <Flex asChild align="center" gap="6" className="hidden md:flex">
            <nav>
              <Link asChild color="gray" weight="medium">
                <RouterLink to="/analyzer">Analyzer</RouterLink>
              </Link>
              {(isAuthenticated || isGuest) && (
                <>
                  <Link asChild color="gray" weight="medium">
                    <RouterLink to="/schedules">Schedules</RouterLink>
                  </Link>
                  <Link asChild color="gray" weight="medium">
                    <RouterLink to="/github-config">GitHub Config</RouterLink>
                  </Link>
                </>
              )}
            </nav>
          </Flex>
        </Flex>

        <Flex align="center" gap="4">
          {isGuest ? (
            <span className="hidden md:inline-block text-xs bg-muted text-muted-foreground px-2 py-0.5 rounded">
              Local Mode
            </span>
          ) : isAuthenticated && user?.email ? (
            <Text size="2" color="gray" className="hidden md:inline-block">
              {user.email}
            </Text>
          ) : (
            <Flex align="center" gap="3" className="hidden sm:flex">
              <RouterLink
                to="/login"
                className="text-sm font-medium text-foreground hover:text-teal-500 transition-colors"
              >
                Log in
              </RouterLink>
              <RouterLink
                to="/signup"
                className="text-sm font-medium px-3 py-1.5 rounded-md bg-teal-500 text-white hover:bg-teal-600 transition-colors"
              >
                Sign up
              </RouterLink>
            </Flex>
          )}
          <ThemeToggle />

          <Box className="relative">
            <IconButton
              variant="ghost"
              color="gray"
              onClick={() => setMenuOpen(!menuOpen)}
            >
              <Menu className="h-5 w-5" />
            </IconButton>

            {menuOpen && (
              <Box className="absolute right-0 mt-2 w-52 rounded-md bg-popover p-1 shadow-md border border-border z-50">
                {isAuthenticated ? (
                  <>
                    {user?.isGuest && (
                      <div className="px-3 py-2 border-b border-border mb-1">
                        <Text size="2" weight="bold" className="block">
                          Local / Guest Mode
                        </Text>
                      </div>
                    )}
                    {!user?.isGuest && user?.email && (
                      <div className="px-3 py-2 border-b border-border mb-1">
                        <Text
                          size="1"
                          color="gray"
                          className="truncate block font-medium"
                        >
                          Signed in as
                        </Text>
                        <Text
                          size="2"
                          weight="bold"
                          className="truncate block text-foreground"
                        >
                          {user.email}
                        </Text>
                      </div>
                    )}
                    <Link asChild color="gray">
                      <RouterLink
                        to="/analyzer"
                        className="block px-3 py-2 text-sm rounded-sm hover:bg-accent hover:text-accent-foreground"
                        onClick={() => setMenuOpen(false)}
                      >
                        Analyzer
                      </RouterLink>
                    </Link>
                    <Link asChild color="gray">
                      <RouterLink
                        to="/schedules"
                        className="block px-3 py-2 text-sm rounded-sm hover:bg-accent hover:text-accent-foreground"
                        onClick={() => setMenuOpen(false)}
                      >
                        Schedules
                      </RouterLink>
                    </Link>
                    <Link asChild color="gray">
                      <RouterLink
                        to="/github-config"
                        className="block px-3 py-2 text-sm rounded-sm hover:bg-accent hover:text-accent-foreground"
                        onClick={() => setMenuOpen(false)}
                      >
                        GitHub Config
                      </RouterLink>
                    </Link>
                    {!user?.isGuest && (
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="w-full flex items-center gap-2 px-3 py-2 text-sm rounded-sm text-red-500 hover:bg-red-50 hover:text-red-600 transition-colors text-left font-medium"
                      >
                        <LogOut className="h-4 w-4" />
                        Logout
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    <Link asChild color="gray">
                      <RouterLink
                        to="/analyzer"
                        className="block px-3 py-2 text-sm rounded-sm hover:bg-accent hover:text-accent-foreground"
                        onClick={() => setMenuOpen(false)}
                      >
                        Analyzer
                      </RouterLink>
                    </Link>
                    <Link asChild color="gray">
                      <RouterLink
                        to="/login"
                        className="block px-3 py-2 text-sm rounded-sm hover:bg-accent hover:text-accent-foreground"
                        onClick={() => setMenuOpen(false)}
                      >
                        Login
                      </RouterLink>
                    </Link>
                    <Link asChild color="gray">
                      <RouterLink
                        to="/signup"
                        className="block px-3 py-2 text-sm rounded-sm hover:bg-accent hover:text-accent-foreground"
                        onClick={() => setMenuOpen(false)}
                      >
                        Sign Up
                      </RouterLink>
                    </Link>
                  </>
                )}
              </Box>
            )}
          </Box>
        </Flex>
      </header>
    </Flex>
  );
}
