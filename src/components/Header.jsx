import { useState } from "react";
import { Link as RouterLink, useNavigate } from "react-router-dom";
import { Menu, Zap, LogOut } from "lucide-react";
import {
  Flex,
  Heading,
  Link,
  Badge,
  IconButton,
  Box,
  Text,
} from "@radix-ui/themes";
import { useAuthStore } from "../stores/authStore";
import { useAnalysisContext } from "../contexts/AnalysisContext";

export function Header() {
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();
  const { isAuthenticated, user, logout } = useAuthStore();
  const { clearAllAnalysisData } = useAnalysisContext();

  const handleLogout = async () => {
    setMenuOpen(false);
    clearAllAnalysisData();
    await logout();
    navigate("/login");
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
            to={isAuthenticated ? "/analyzer" : "/login"}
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

          {isAuthenticated && (
            <Flex asChild align="center" gap="6" className="hidden md:flex">
              <nav>
                <Link asChild color="gray" weight="medium">
                  <RouterLink to="/analyzer">Analyzer</RouterLink>
                </Link>
                <Link asChild color="gray" weight="medium">
                  <RouterLink to="/github-config">GitHub Config</RouterLink>
                </Link>
              </nav>
            </Flex>
          )}
        </Flex>

        <Flex align="center" gap="4">
          {isAuthenticated && user?.email && (
            <Text size="2" color="gray" className="hidden md:inline-block">
              {user.email}
            </Text>
          )}
          <Badge
            color="teal"
            variant="surface"
            className="hidden sm:inline-flex"
          >
            Dark
          </Badge>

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
                    {user?.email && (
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
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2 px-3 py-2 text-sm rounded-sm text-red-500 hover:bg-red-50 hover:text-red-600 transition-colors text-left font-medium"
                    >
                      <LogOut className="h-4 w-4" />
                      Logout
                    </button>
                  </>
                ) : (
                  <>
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
                <div className="sm:hidden w-full text-left px-3 py-2 text-sm border-t border-border mt-1 pt-1">
                  <Badge color="teal" variant="surface">
                    Dark
                  </Badge>
                </div>
              </Box>
            )}
          </Box>
        </Flex>
      </header>
    </Flex>
  );
}
