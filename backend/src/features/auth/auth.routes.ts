import { Router } from "express";
import {
    startLoginController,
    startAdminLoginController,
    loginController,
    getMeController,
    getPlatformMeController,
    logoutController
} from "./auth.controller.js";
import requireSession from "./auth.middleware.js";

const router = Router();

// Unified Google sign-in (supports ?returnTo=...)
router.get("/auth/google", startLoginController); //this is where the req hits from frontend and then after verification, google sends to the 4th route
router.get("/auth/google/admin", startAdminLoginController);
router.get("/c/:slug/auth/google", startLoginController);
router.get("/login", loginController);// this is where google redirects the user after verificaation
router.post("/logout", logoutController);

// Profile inspection
router.get("/me", getPlatformMeController);
router.get("/c/:slug/me", requireSession, getMeController);

export default router;
