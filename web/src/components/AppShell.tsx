import React from "react";
import {
  AppBar,
  Box,
  Button,
  Container,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemText,
  Toolbar,
  Typography,
  useMediaQuery,
} from "@mui/material";
import MenuIcon from "@mui/icons-material/Menu";
import { Link as RouterLink, useLocation } from "react-router-dom";

const navItems = [
  { label: "Groups", to: "/app/groups" },
  { label: "Messages", to: "/app/messages" },
  { label: "Files", to: "/app/files" },
  { label: "Payments", to: "/app/payments" },
  { label: "Notifications", to: "/app/notifications" },
];

export function AppShell(props: { onLogout: () => void; children: React.ReactNode }) {
  const location = useLocation();
  const isDesktop = useMediaQuery("(min-width:900px)");
  const [open, setOpen] = React.useState(false);

  const drawer = (
    <Box sx={{ width: 280 }}>
      <Box sx={{ p: 2 }}>
        <Typography variant="h6">App</Typography>
      </Box>
      <Divider />
      <List>
        {navItems.map((n) => (
          <ListItemButton
            key={n.to}
            component={RouterLink}
            to={n.to}
            selected={location.pathname === n.to}
            onClick={() => setOpen(false)}
          >
            <ListItemText primary={n.label} />
          </ListItemButton>
        ))}
      </List>
      <Divider />
      <Box sx={{ p: 2 }}>
        <Button fullWidth onClick={props.onLogout} variant="outlined">
          Logout
        </Button>
      </Box>
    </Box>
  );

  return (
    <Box sx={{ display: "flex", minHeight: "100vh" }}>
      <AppBar position="fixed" elevation={0} color="transparent">
        <Toolbar sx={{ backdropFilter: "blur(12px)" }}>
          {!isDesktop && (
            <IconButton edge="start" onClick={() => setOpen(true)} aria-label="menu">
              <MenuIcon />
            </IconButton>
          )}
          <Typography sx={{ flex: 1 }} fontWeight={700}>
            Full‑stack App
          </Typography>
          {isDesktop && (
            <Button onClick={props.onLogout} variant="outlined">
              Logout
            </Button>
          )}
        </Toolbar>
      </AppBar>

      <Box component="nav" sx={{ width: { md: 280 }, flexShrink: { md: 0 } }}>
        {isDesktop ? (
          <Drawer
            variant="permanent"
            open
            PaperProps={{ sx: { width: 280, mt: 8, borderRight: "1px solid rgba(0,0,0,0.06)" } }}
          >
            {drawer}
          </Drawer>
        ) : (
          <Drawer open={open} onClose={() => setOpen(false)}>
            {drawer}
          </Drawer>
        )}
      </Box>

      <Box component="main" sx={{ flex: 1, pt: 10, pb: 4 }}>
        <Container maxWidth="lg">{props.children}</Container>
      </Box>
    </Box>
  );
}

