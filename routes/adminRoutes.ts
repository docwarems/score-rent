const { Router } = require("express");
const adminController = require("../controllers/adminController");
const {
  requireAuth,
  checkUser,
  requireUserVerified,
  requireAdmin,
} = require("../middleware/authMiddleware");
import { getScoreTypes } from "../utils/score-utils";
import { getVoiceOptions } from "../models/User";

export const admin = Router();

// All routes require authentication and admin privileges
admin.get("*", requireAuth, requireAdmin);
admin.post("*", requireAuth, requireAdmin);

// GET endpoint for checkout photo
admin.get("/getCheckoutPhoto", adminController.getCheckoutPhoto_get);

// All routes require authentication and admin privileges
admin.get("*", requireAuth, requireAdmin);
admin.post("*", requireAuth, requireAdmin);

// Score management routes
admin.post("/uploadCheckoutPhoto", adminController.uploadCheckoutPhoto_post);

// Score management routes
admin.get("/register", (req: any, res: any) =>
  res.render("register-score", { scoreType: res.locals.scoreType })
);
admin.post("/register", adminController.register_score_post);
admin.get("/checkout", (req: any, res: any) =>
  res.render("checkout", {
    checkoutUser: res.locals.checkoutUser,
    checkoutScore: res.locals.checkoutScore,
    users: undefined,
  })
);
admin.post("/checkout", adminController.checkout_post);
admin.post("/updateCheckout", adminController.updateCheckout_post);
admin.get("/checkin", (req: any, res: any) =>
  res.render("checkin", {
    checkinScore: res.locals.checkinScore,
  })
);
admin.post("/checkin", adminController.checkin_post);

// User management routes
admin.post("/userSearch", adminController.userSearch_post);
admin.post("/updateUser", adminController.updateUser_post);

exports.admin.get("/history", async (req: any, res: any) =>
  res.render("score-history", {
    id: undefined,
    checkouts: undefined,
    error: undefined,
  })
);
exports.admin.post("/history", adminController.scoreHistory_post);

exports.admin.get("/vue-test", async (req: any, res: any) =>
  res.render("vue-test")
);
exports.admin.get("/vue-test.js", async (req: any, res: any) =>
  res.render("vue-test.vue", {
    age: 66,
  })
);

exports.admin.get("/checkouts-vue", async (req: any, res: any) =>
  res.render("checkouts-vue", {
    admin: true,
    signatures: JSON.stringify(await getScoreTypes()),
    voiceOptions: JSON.stringify(getVoiceOptions()),
    filter: JSON.stringify({ signature: "", checkedOut: true }),
    checkouts: undefined,
    error: undefined,
    hasError: false,
    checkoutsApiPath: "/admin/checkouts-vue",
  })
);
admin.post("/checkouts-vue", adminController.checkouts_vue_post);

admin.get("/users-vue", adminController.users_vue_get);
admin.post("/users-vue", adminController.users_vue_post);

admin.get("/register-score-vue", (req: any, res: any) =>
  res.render("register-score-vue")
);

admin.get("/early-reminder", adminController.early_reminder_get);
admin.post("/early-reminder", adminController.early_reminder_post);

admin.get("/reminder-borrowers", adminController.reminder_borrowers_get);

admin.get("/return-reminder", adminController.return_reminder_get);
admin.post("/return-reminder", adminController.return_reminder_post);

admin.get("/email-queue-stats", adminController.email_queue_stats_get);
admin.get("/test-email", adminController.send_test_email_get);

admin.get("/edit-score-state", (req: any, res: any) =>
  res.render("edit-score-state")
);
admin.post("/edit-score-state", adminController.editScoreState_post);
admin.post("/edit-score-state/update", adminController.updateScoreState_post);
