"use strict";
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.checkouts_vue = exports.checkouts = void 0;
module.exports.getCheckoutPhoto_get = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const { checkoutId } = req.query;
        if (!checkoutId) {
            return res
                .status(400)
                .json({ success: false, error: "checkoutId required" });
        }
        const score = yield Score_1.Score.findOne({ "checkouts._id": checkoutId });
        if (!score) {
            return res
                .status(404)
                .json({ success: false, error: "Checkout not found in any Score" });
        }
        // Use .find, not .id, for TS compatibility
        const checkout = score.checkouts.find((c) => c._id === checkoutId);
        if (!checkout) {
            return res
                .status(404)
                .json({ success: false, error: "Checkout not found as subdocument" });
        }
        if (!checkout.photoBase64) {
            return res
                .status(404)
                .json({ success: false, error: "No photo stored for this checkout" });
        }
        return res.json({ success: true, photoBase64: checkout.photoBase64 });
    }
    catch (err) {
        let errorMsg = "Unknown error";
        if (err instanceof Error)
            errorMsg = err.message;
        return res.status(500).json({ success: false, error: errorMsg });
    }
});
module.exports.uploadCheckoutPhoto_post = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    console.log("uploadCheckoutPhoto_post", { checkoutId: req.body.checkoutId });
    try {
        const { checkoutId, imageBase64 } = req.body;
        if (!checkoutId || !imageBase64) {
            return res
                .status(400)
                .json({ success: false, error: "checkoutId and imageBase64 required" });
        }
        // Find the Score document containing the checkout
        const score = yield Score_1.Score.findOne({ "checkouts._id": checkoutId });
        if (!score) {
            return res
                .status(404)
                .json({ success: false, error: "Checkout not found in any Score" });
        }
        // Find the checkout subdocument (use .find for TS compatibility)
        const checkout = score.checkouts.find((c) => c._id === checkoutId);
        if (!checkout) {
            return res
                .status(404)
                .json({ success: false, error: "Checkout not found as subdocument" });
        }
        checkout.photoBase64 = imageBase64;
        yield score.save();
        return res.json({ success: true });
    }
    catch (err) {
        let errorMsg = "Unknown error";
        if (err instanceof Error)
            errorMsg = err.message;
        return res.status(500).json({ success: false, error: errorMsg });
    }
});
const User_1 = require("../models/User");
const Score_1 = require("../models/Score");
const Checkout_1 = require("../models/Checkout");
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
require("dotenv").config();
const misc_utils_1 = require("../utils/misc-utils");
const EmailQueue_1 = require("../models/EmailQueue");
const uuid_1 = require("uuid");
const i18next_1 = __importDefault(require("i18next"));
const score_utils_1 = require("../utils/score-utils");
const email_queue_utils_1 = require("../utils/email-queue-utils");
const email_template_utils_1 = require("../utils/email-template-utils");
const handleSaveErrors = (err, type) => {
    console.log(err.message, err.code);
    let errors = {
        signature: "",
    };
    if (err.code === 11000) {
        if (!type) {
        }
        else if (type == "signature") {
            errors.signature = "Diese Notensignatur ist bereits in Verwendung";
        }
        return errors;
    }
    return errors;
};
const t = (req, key, options) => {
    const acceptLang = req.headers["accept-language"] || "de";
    const lng = acceptLang.startsWith("en") ? "en" : "de";
    return i18next_1.default.t(key, Object.assign(Object.assign({}, options), { lng }));
};
module.exports.register_score_get = (req, res) => {
    res.redirect("/register-score");
};
module.exports.register_score_post = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { composer, work, signature, count } = req.body;
    try {
        const scoreType = yield Score_1.ScoreType.create({
            composer,
            work,
            signature,
            count,
        });
        // Nun die einzelnen Exemplare speichern
        for (let i = 1; i <= count; i++) {
            try {
                const score = yield Score_1.Score.create({
                    signature,
                    id: signature + "-" + i,
                });
            }
            catch (error) {
                console.error("Error creating score", error);
                res.status(500).json({ message: "Internal server error" });
            }
        }
        res.status(201).json({ scoreType: scoreType._id });
    }
    catch (err) {
        const errors = handleSaveErrors(err, "signature");
        res.status(400).json({ errors });
    }
});
module.exports.checkout_get = (req, res) => {
    res.redirect("/checkout");
};
module.exports.checkout_post = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { userJwtOrCheckoutId, userId, userLastName, scoreId, scoreExtId, state, date, comment, allowDoubleCheckout, checkoutId, } = req.body;
    const { isAdmin, isPlaywright } = res.locals.user;
    try {
        if (userId && scoreId) {
            let score = yield Score_1.Score.findOne({ id: scoreId });
            if (score) {
                // check if this user already checked out a copy of this score type
                const scoreTypeId = scoreId.substr(0, scoreId.lastIndexOf("-"));
                const checkedOutScores = yield Score_1.Score.find({
                    checkedOutByUserId: userId,
                });
                const checkedOutScoresOfCurrentType = checkedOutScores.find(
                // TODO: can for sure be done in one query
                (score) => score.id.substr(0, score.id.lastIndexOf("-")) === scoreTypeId);
                const doubleCheckoutIsAllowed = allowDoubleCheckout === "allow";
                if (!checkedOutScoresOfCurrentType ||
                    (doubleCheckoutIsAllowed && comment) || // a double checkout requires a reason in comment
                    userId == User_1.USER_UNKNOWN // checkout by sheet with dummy user
                ) {
                    const checkout = new Checkout_1.Checkout({
                        _id: checkoutId || (0, uuid_1.v4)(),
                        userId,
                        scoreId,
                        checkoutComment: comment,
                        checkoutTimestamp: date ? date : new Date(),
                    });
                    score.checkedOutByUserId = userId;
                    score.extId = scoreExtId; // this is primilarly useful for the post-checkout from rental receipt usecase
                    score.state = state;
                    score.checkouts.push(checkout);
                    score = yield score.save();
                    if (score) {
                        const user = yield User_1.User.findOne({ id: userId });
                        if (user && !isPlaywright) {
                            try {
                                // sending may fail with "sent limit exceeded" error
                                yield sendCheckoutConfirmationEmail(user, score, (0, misc_utils_1.getEnvVar)("EMAIL_TEST_RECIPIENT"));
                            }
                            catch (error) {
                                console.error(error);
                                score.checkouts.pop();
                                checkout.checkoutConfirmationEmailNotSent = true;
                                score.checkouts.push(checkout);
                                yield score.save();
                            }
                        }
                        res.status(201).json({ checkoutScore: score });
                    }
                    else {
                        res
                            .status(400)
                            .json({ errors: "Update score with checkout record failed" });
                    }
                }
                else {
                    res.status(400).json({
                        // errors: `User with Id ${userId} has already checked out score Id ${checkedOutScoresOfCurrentType.id}. To allow another checkout check checkbox and specify reason in comment field.`,
                        errors: t(req, "score.checkout.double", {
                            scoreId: checkedOutScoresOfCurrentType.id,
                        }),
                    });
                }
            }
        }
        else if (scoreId) {
            const score = yield Score_1.Score.findOne({ id: scoreId });
            if (score) {
                const checkedOutByUserId = score.checkedOutByUserId;
                if (checkedOutByUserId) {
                    // res.status(400).json({ message: `Score ${scoreId} already checked out by user Id ${checkedOutByUserId}` });
                    res.status(400).json({
                        errors: `Score ${scoreId} already checked out by user Id ${checkedOutByUserId}`,
                    });
                }
                else {
                    res.status(201).json({ checkoutScore: score });
                }
            }
            else {
                res.status(400).json({ errors: `Score with Id ${scoreId} not found` });
            }
        }
        else if (userJwtOrCheckoutId) {
            // decode JWT and look up user
            // if JWT invalid we check if the text could be a choutout receipt id
            let jwtInvalid = false;
            jsonwebtoken_1.default.verify(userJwtOrCheckoutId, process.env.JWT_SECRET, (err, decodedToken) => __awaiter(void 0, void 0, void 0, function* () {
                let userId, checkoutId;
                if (err) {
                    jwtInvalid = true;
                    const text = userJwtOrCheckoutId;
                    if (text.startsWith("C-")) {
                        // looks like a checkout Id; we continue with the "un.known" user.
                        checkoutId = text;
                        userId = User_1.USER_UNKNOWN;
                    }
                    else {
                        res.status(400).json({
                            errors: `Kein gültiger User oder Leihzettel QR Code!`,
                        });
                        return;
                    }
                }
                else {
                    userId = decodedToken.id;
                    checkoutId = "";
                }
                let checkoutUser = yield User_1.User.findOne({ id: userId });
                if (checkoutUser) {
                    res
                        .status(201)
                        .json({ checkoutUser, checkoutId, USER_UNKNOWN: User_1.USER_UNKNOWN });
                }
                else {
                    res
                        .status(400)
                        .json({ errors: `User with Id ${userId} not found` });
                }
            }));
        }
        else if (userId) {
            // User selected from user search result
            const user = yield User_1.User.findOne({ id: userId });
            if (user) {
                res.status(201).json({ checkoutUser: user, checkoutId: "" });
            }
            else {
                res.status(400).json({ errors: `User with Id ${userId} not found` });
            }
        }
        else if (userLastName) {
            // case-insensitive search at beginning
            const users = yield User_1.User.find({
                lastName: { $regex: `^${userLastName}`, $options: "i" },
            });
            res.render("checkout", {
                users,
            });
        }
    }
    catch (error) {
        res.status(500).json({ error });
    }
});
module.exports.checkin_post = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { scoreId, comment } = req.body;
    const { isAdmin, isPlaywright } = res.locals.user;
    try {
        if (scoreId && comment != undefined) {
            // checkin request
            let score = yield Score_1.Score.findOne({ id: scoreId });
            if (score) {
                if (score.checkedOutByUserId) {
                    // current (open) checkout record should be last element of array
                    const checkout = score.checkouts[score.checkouts.length - 1];
                    if (checkout.checkinTimestamp) {
                        // that's an error because last checkout record is not an open checkout
                        res.status(400).json({
                            errors: `Checkout record not found for score with Id ${scoreId}`,
                        });
                    }
                    else {
                        // we have a true checkout record
                        const checkedOutByUserId = score.checkedOutByUserId;
                        const user = yield User_1.User.findOne({ id: checkedOutByUserId });
                        if (user) {
                            // res.status(200).json({ checkinScore: score, checkinUser: user });
                            score.checkedOutByUserId = ""; // mark this score as "not checked out"
                            checkout.checkinTimestamp = new Date();
                            checkout.checkinComment = comment;
                            score = yield score.save();
                            if (score) {
                                if (!isPlaywright) {
                                    try {
                                        // sending may fail with "sent limit exceeded" error
                                        yield sendCheckinConfirmationEmail(user, score, (0, misc_utils_1.getEnvVar)("EMAIL_TEST_RECIPIENT"));
                                    }
                                    catch (error) {
                                        console.error(error);
                                        checkout.checkinConfirmationEmailNotSent = true;
                                        yield score.save();
                                    }
                                }
                                res.status(201).json({ checkinScore: score });
                            }
                            else {
                                res.status(400).json({
                                    errors: "Update score checkout record for checkin failed",
                                });
                            }
                        }
                        else {
                            res.status(400).json({
                                errors: `Score ${scoreId} checked out by user Id ${checkedOutByUserId}, but no user found with this id`,
                            });
                        }
                    }
                }
            }
            else {
                res.status(400).json({
                    errors: `Found score with Id ${scoreId} but it's not checked out`,
                });
            }
        }
        else if (scoreId) {
            // search score and return checkin form
            const score = yield Score_1.Score.findOne({ id: scoreId });
            if (score) {
                const checkedOutByUserId = score.checkedOutByUserId;
                if (checkedOutByUserId) {
                    const user = yield User_1.User.findOne({ id: checkedOutByUserId });
                    if (user) {
                        res.status(200).json({ checkinScore: score, checkinUser: user });
                    }
                    else {
                        res.status(400).json({
                            errors: `Score ${scoreId} checked out by user Id ${checkedOutByUserId}, but no user found with this id`,
                        });
                    }
                }
                else {
                    res
                        .status(400)
                        .json({ errors: `Score with Id ${scoreId} is not checked out` });
                }
            }
            else {
                res.status(400).json({ errors: `Score with Id ${scoreId} not found` });
            }
        }
    }
    catch (error) {
        res.status(500).json({ error });
    }
});
/**
 * Fälle
 * - Checkouts ermitteln
 *   - mit/ohne User Einschränkung
 *
 * @param res
 * @param signature
 * @param checkedOut
 * @param admin
 * @param userId
 */
function checkouts(res, signature, checkedOut, admin, userId) {
    return __awaiter(this, void 0, void 0, function* () {
        let sigFilter = signature && signature !== score_utils_1.SIGNATURE_ALL.id ? { signature } : {};
        let scoreTypeTotalCount;
        let scoreTypeTotalCheckedOutCount;
        try {
            let error = undefined;
            if (!signature) {
                error = "Bitte Signatur auswählen";
            }
            let checkoutsWithUser = [];
            if (signature) {
                const scoreType = yield Score_1.ScoreType.findOne({ signature });
                scoreTypeTotalCount = scoreType === null || scoreType === void 0 ? void 0 : scoreType.count;
                // const scores = await Score.find(filter, "checkouts") // return only checkouts property
                const scores = yield Score_1.Score.find(sigFilter).populate("checkouts").exec(); // TODO: when exec and when not? // TODO: is populate() correct? See https://mongoosejs.com/docs/subdocs.html
                const checkedOutScoreIdSet = new Set();
                checkoutsWithUser = yield getCheckoutsWithUser(scores, checkedOutScoreIdSet, checkedOut, userId);
                scoreTypeTotalCheckedOutCount = checkedOutScoreIdSet.size;
            }
            res.render("checkouts", {
                admin,
                signatures: yield (0, score_utils_1.getScoreTypes)(),
                signatureMap: yield (0, score_utils_1.getScoreTypeMap)(),
                SIGNATURE_ALL: score_utils_1.SIGNATURE_ALL,
                filter: { signature, checkedOut },
                checkouts: checkoutsWithUser,
                scoreTypeTotalCount,
                scoreTypeTotalCheckedOutCount,
                error,
            });
        }
        catch (error) {
            res.status(500).json({ error });
        }
        function getCheckoutsWithUser(scores, checkedOutScoreIdSet, onlyCheckedOut, onlyForUserId) {
            return __awaiter(this, void 0, void 0, function* () {
                const userMap = yield getUserMap(scores);
                let checkoutsWithUser = [];
                for (const score of scores) {
                    for (const checkout of score.checkouts) {
                        checkedOutScoreIdSet.add(score.id);
                        if ((!onlyCheckedOut || !checkout.checkinTimestamp) &&
                            (!onlyForUserId || checkout.userId === onlyForUserId)) {
                            const user = userMap.get(checkout.userId);
                            checkoutsWithUser.push({
                                checkout,
                                user,
                                scoreExtId: score.extId,
                                signature: score.signature,
                            });
                        }
                    }
                }
                return checkoutsWithUser;
                function getUserMap(scores) {
                    return __awaiter(this, void 0, void 0, function* () {
                        const userIds = []; // TODO: Set
                        for (const score of scores) {
                            for (const checkout of score.checkouts) {
                                userIds.push(checkout.userId);
                            }
                        }
                        const userMap = (yield User_1.User.find({ id: { $in: userIds } })).reduce((map, user) => map.set(user.id, user), new Map());
                        return userMap;
                    });
                }
            });
        }
    });
}
exports.checkouts = checkouts;
module.exports.checkouts_vue_post = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { signature, checkedOut, userId, withCheckoutSheet } = req.body;
    const admin = true;
    yield checkouts_vue(res, signature, checkedOut, admin, userId, withCheckoutSheet);
});
/**
 * Fälle
 * - Checkouts ermitteln
 *   - mit/ohne User Einschränkung
 *
 * @param res
 * @param signature
 * @param checkedOut if true return only open checkouts
 * @param admin
 * @param userId if defined return checkouts only for this user
 */
function checkouts_vue(res, signature, checkedOut, admin, userId, withCheckoutSheet = false) {
    return __awaiter(this, void 0, void 0, function* () {
        let sigFilter = signature && signature !== score_utils_1.SIGNATURE_ALL.id ? { signature } : {};
        let scoreTypeTotalCount;
        let scoreTypeTotalCheckedOutCount;
        try {
            let error = undefined;
            if (!signature) {
                error = "Bitte Signatur auswählen";
            }
            let checkoutsWithUser = [];
            if (signature) {
                const scoreType = yield Score_1.ScoreType.findOne({ signature });
                scoreTypeTotalCount = scoreType === null || scoreType === void 0 ? void 0 : scoreType.count;
                // const scores = await Score.find(filter, "checkouts") // return only checkouts property
                const scores = yield Score_1.Score.find(sigFilter).populate("checkouts").exec();
                const checkedOutScoreIdSet = new Set();
                checkoutsWithUser = yield getCheckoutsWithUser(scores, checkedOutScoreIdSet, checkedOut, userId, withCheckoutSheet);
                scoreTypeTotalCheckedOutCount = checkedOutScoreIdSet.size;
            }
            res.status(201).json({
                admin,
                signatures: JSON.stringify(yield (0, score_utils_1.getScoreTypes)()),
                signatureMap: JSON.stringify(yield (0, score_utils_1.getScoreTypeMap)()),
                SIGNATURE_ALL: score_utils_1.SIGNATURE_ALL,
                filter: JSON.stringify({ signature, checkedOut }),
                checkouts: checkoutsWithUser,
                scoreTypeTotalCount,
                scoreTypeTotalCheckedOutCount,
                error,
            });
        }
        catch (error) {
            res.status(500).json({ error });
        }
        function getCheckoutsWithUser(scores, checkedOutScoreIdSet, onlyCheckedOut, onlyForUserId, onlyCheckoutSheet) {
            var _a, _b, _c;
            return __awaiter(this, void 0, void 0, function* () {
                const userMap = yield getUserMap(scores);
                let checkouts = [];
                for (const score of scores) {
                    for (const checkout of score.checkouts) {
                        checkedOutScoreIdSet.add(score.id);
                        if ((!onlyCheckedOut || !checkout.checkinTimestamp) &&
                            (!onlyForUserId || checkout.userId === onlyForUserId) &&
                            (!onlyCheckoutSheet ||
                                (typeof checkout._id === "string" && checkout._id.startsWith("C-")))) {
                            const user = userMap.get(checkout.userId);
                            const userName = user
                                ? user.firstName + " " + user.lastName
                                : checkout.userId;
                            const voice = (_a = user === null || user === void 0 ? void 0 : user.voice) !== null && _a !== void 0 ? _a : "?";
                            const namePlusVoice = `${userName} (${voice})`;
                            const email = (_b = user === null || user === void 0 ? void 0 : user.email) !== null && _b !== void 0 ? _b : "";
                            checkouts.push({
                                id: checkout._id,
                                checkoutTimestamp: checkout.checkoutTimestamp
                                    ? checkout.checkoutTimestamp.toLocaleDateString("de-DE")
                                    : "",
                                checkoutComment: checkout.checkoutComment,
                                checkinTimestamp: checkout.checkinTimestamp
                                    ? checkout.checkinTimestamp.toLocaleDateString("de-DE")
                                    : "",
                                checkinComment: checkout.checkinComment,
                                scoreId: score.id,
                                scoreExtId: score.extId,
                                signature: score.signature,
                                scoreState: score.state,
                                user: {
                                    id: checkout.userId,
                                    name: userName,
                                    namePlusVoice,
                                    email,
                                    voice: user === null || user === void 0 ? void 0 : user.voice,
                                    active: (_c = user === null || user === void 0 ? void 0 : user.active) !== null && _c !== void 0 ? _c : true,
                                    exists: !!user, // false if there is no user record for the checkout's user id
                                },
                            });
                        }
                    }
                }
                return checkouts;
                function getUserMap(scores) {
                    return __awaiter(this, void 0, void 0, function* () {
                        const userIds = []; // TODO: Set
                        for (const score of scores) {
                            for (const checkout of score.checkouts) {
                                userIds.push(checkout.userId);
                            }
                        }
                        const userMap = (yield User_1.User.find({ id: { $in: userIds } })).reduce((map, user) => map.set(user.id, user), new Map());
                        return userMap;
                    });
                }
            });
        }
    });
}
exports.checkouts_vue = checkouts_vue;
const sendCheckoutConfirmationEmail = (user, score, testRecipient) => __awaiter(void 0, void 0, void 0, function* () {
    const subject = "Hans-Sachs-Chor Noten ausgeliehen";
    const extIdText = score.extId ? ` (externe Nummer: ${score.extId})` : "";
    const html = `
    Liebe(r) ${user.firstName} ${user.lastName},
    <p>
    Du hast Noten "${(yield (0, score_utils_1.getScoreTypeMap)()).get(score.signature)}" mit Nummer ${score.id} ${extIdText} vom Hans-Sachs-Chor ausgeliehen.<br>
    Bitte behandle die Noten pfleglich und nehme Eintragungen nur mit Bleistift vor.<br>
    Nach dem Konzert gebe die Noten bitte zeitnah an den Chor zurück.<br>
    Vorher radiere bitte deine Eintragungen aus.<br>    
    <p>
    Wenn du das Konzert nicht mitsingen kannst, gib die Noten bitte so schnell wie möglich zurück, damit sie anderen zur Verfügung stehen.<br>
    <p>
    Und nun viel Spaß beim Proben und viel Erfolg beim Konzert!
    <p>
    Michael S. (Hans-Sachs-Chor Notenwart)
    <p>
    P.S.: Diese E-Mail wurde automatisch versendet
  `;
    yield sendConfirmationEmail(user, subject, html, testRecipient);
});
const sendCheckinConfirmationEmail = (user, score, testRecipient) => __awaiter(void 0, void 0, void 0, function* () {
    const subject = "Hans-Sachs-Chor Noten Rückgabe erfolgt";
    const extIdText = score.extId ? ` (externe Nummer: ${score.extId})` : "";
    const html = `
  Liebe(r) ${user.firstName} ${user.lastName},
  <p>
  Du hast die Noten "${(yield (0, score_utils_1.getScoreTypeMap)()).get(score.signature)}" mit Nummer ${score.id}${extIdText} zurückgegeben. Vielen Dank!
  <p>
  Michael S. (Hans-Sachs-Chor Notenwart)
  <p>
  p.s.: Diese E-Mail wurde automatisch versendet
`;
    yield sendConfirmationEmail(user, subject, html, testRecipient);
});
const sendConfirmationEmail = (user, subject, html, testRecipient) => __awaiter(void 0, void 0, void 0, function* () {
    const email = testRecipient ? testRecipient : user.email;
    if (email) {
        const mailOptions = {
            from: process.env.SMTP_FROM,
            to: email,
            subject,
            html,
        };
        const result = yield email_queue_utils_1.emailQueueService.queueEmail(mailOptions); // we use queue because delayed sending is no problem
        if (misc_utils_1.mailTransporter.logger) {
            console.log("Queued confirmation e-mail:", result);
        }
    }
    else {
        console.log(`No confirmation sent because no e-mail for user ${user.id} defined.`);
    }
});
module.exports.updateCheckout_post = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { scoreId, checkoutId, checkoutComment, checkinComment, userId } = req.body;
    let score = yield Score_1.Score.findOne({ id: scoreId });
    // const score = await Score.findOne({ "checkouts._id" : checkoutId });  // interesting to find a score just by the _id of one of it's checkouts
    if (score) {
        // console.log("score found");
        // TODO: works, but question is if we can do a query which just returns the checkout without returning the whole score first
        const checkout = score.checkouts.find((checkout) => checkout._id == checkoutId);
        if (checkout) {
            // console.log("checkout found");
            checkout.checkoutComment = checkoutComment;
            checkout.checkinComment = checkinComment;
            if (userId) {
                checkout.userId = userId;
                score.checkedOutByUserId = userId;
            }
            score = yield score.save();
            if (score) {
                res.status(201).json({ updateScore: score });
            }
        }
        else {
            return res.status(500).json({
                message: `checkout Id ${checkoutId} not found for score with Id ${scoreId}`,
            }); // TODO: 4xx error
        }
    }
    else {
        return res
            .status(500)
            .json({ message: `score not found with Id ${scoreId}` }); // TODO: 4xx error
    }
});
module.exports.userSearch_post = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { lastName } = req.body;
    let users = []; // empty string should return empty users array
    if (lastName) {
        // case-insensitive search at beginning
        users = yield User_1.User.find({
            lastName: { $regex: `^${lastName}`, $options: "i" },
        });
    }
    res.status(201).json({ users });
});
module.exports.updateUser_post = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { id, email, active, voice } = req.body;
    try {
        const user = yield User_1.User.findOne({ id });
        if (!user) {
            return res
                .status(404)
                .json({ errors: `Benutzer mit Id ${id} nicht gefunden` });
        }
        // store a missing email as undefined: the unique sparse index would reject a second ""
        user.set("email", email || undefined);
        // An address entered by an admin counts as verified. Not for manually registered users:
        // they share a common password until they set their own by password reset, which verifies them.
        if (user.email && user.isModified("email") && !user.isManuallyRegistered) {
            user.isVerified = true;
            user.verificationToken = undefined;
        }
        user.active = !!active;
        user.voice = voice;
        yield user.save();
        // return only the edited fields, not the whole user including the password hash
        res.status(201).json({
            updateUser: {
                id: user.id,
                email: user.email,
                active: user.active,
                voice: user.voice,
            },
        });
    }
    catch (error) {
        console.error(`Error updating user ${id}:`, error);
        if (error.code === 11000) {
            return res
                .status(400)
                .json({ errors: "Diese E-Mail Adresse ist bereits in Verwendung" });
        }
        res.status(500).json({ errors: "Fehler beim Speichern des Benutzers" });
    }
});
// Code similar to checkouts_post
module.exports.scoreHistory_post = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    let { id } = req.body;
    id = id.trim();
    let checkoutsWithUser = [];
    let error;
    const score = yield Score_1.Score.findOne({ id });
    if (score) {
        // get map of users who checked out this score
        const userIds = []; // TODO: Set
        for (const checkout of score.checkouts) {
            userIds.push(checkout.userId);
        }
        const userMap = yield (yield User_1.User.find({ id: { $in: userIds } })).reduce((map, user) => map.set(user.id, user), new Map());
        // assign user objects to checkouts and collect total number of checked out scores
        const checkedOutScoresSet = new Set();
        for (const checkout of score.checkouts) {
            checkedOutScoresSet.add(score.id);
            const user = userMap.get(checkout.userId);
            checkoutsWithUser.push({
                checkout,
                user,
                scoreExtId: score.extId,
                signature: score.signature,
            });
        }
    }
    else {
        error = `Score with Id ${id} not found!`;
    }
    res.render("score-history", {
        id,
        signatureMap: yield (0, score_utils_1.getScoreTypeMap)(),
        checkouts: checkoutsWithUser,
        error,
    });
});
module.exports.users_vue_get = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    res.render("users-vue", {
        filter: JSON.stringify({ active: true }),
        users: [],
        voiceOptions: JSON.stringify((0, User_1.getVoiceOptions)()),
    });
});
module.exports.users_vue_post = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { active } = req.body;
    const users = yield User_1.User.find({ $or: [{ active }, { active: null }] }).sort("lastName");
    res.status(201).json({
        voiceOptions: (0, User_1.getVoiceOptions)(),
        users: users.map((u) => {
            var _a;
            return ({
                id: u.id,
                firstName: u.firstName,
                lastName: u.lastName,
                email: u.email,
                voice: u.voice,
                memberState: u.memberState,
                active: (_a = u.active) !== null && _a !== void 0 ? _a : true,
            });
        }),
    });
});
module.exports.email_queue_stats_get = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const verbose = req.query.verbose === "1" || req.query.verbose === "true";
        const showFailed = req.query.showFailed === "1" || req.query.showFailed === "true";
        const stats = yield email_queue_utils_1.emailQueueService.getQueueStats(verbose);
        const canSend = yield email_queue_utils_1.emailQueueService.canSendEmail();
        // Fetch failed emails if requested
        let failedEmails = [];
        if (showFailed) {
            failedEmails = yield EmailQueue_1.EmailQueue.find({ status: "failed" })
                .sort({ createdAt: -1 })
                .select("to subject error attempts maxAttempts createdAt campaign")
                .lean();
            // Debug logging
            if (failedEmails.length > 0) {
                console.log("DEBUG: Failed emails retrieved:", JSON.stringify(failedEmails.slice(0, 3), null, 2));
            }
        }
        res.render("email-queue-stats", {
            stats: Object.assign(Object.assign({}, stats), { canSendMore: canSend }),
            verbose,
            showFailed,
            failedEmails,
            error: undefined,
            generatedAt: new Date(),
        });
    }
    catch (error) {
        res.status(500).render("email-queue-stats", {
            stats: undefined,
            verbose: req.query.verbose === "1" || req.query.verbose === "true",
            showFailed: false,
            failedEmails: [],
            error: error instanceof Error ? error.message : "Unknown error",
            generatedAt: new Date(),
        });
    }
});
module.exports.send_test_email_get = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    if (!(0, misc_utils_1.getEnvVar)("EMAIL_TEST_RECIPIENT")) {
        res.status(500).json({
            error: new Error(`no EMAIL_TEST_RECIPIENT defined in env`).message,
        });
    }
    const mailOptions = {
        from: process.env.SMTP_FROM,
        to: (0, misc_utils_1.getEnvVar)("EMAIL_TEST_RECIPIENT"),
        subject: "test",
        html: "<h3>a test message</h3>",
    };
    const result = yield email_queue_utils_1.emailQueueService.queueEmail(mailOptions);
    if (misc_utils_1.mailTransporter.logger) {
        console.log("Queued confirmation e-mail:", result);
    }
    res.redirect("/admin/email-queue-stats");
});
/**
 * Collect all checked out scores of the given signature together with their
 * borrower. Returns one entry per checked out copy, because a reminder e-mail is
 * sent for every borrowed copy - a user with two copies receives two e-mails.
 */
const collectReminderBorrowers = (signature) => __awaiter(void 0, void 0, void 0, function* () {
    var _a;
    const scores = yield Score_1.Score.find({
        signature: signature,
        checkedOutByUserId: { $ne: "" }, // not empty means checked out
    });
    const recipients = []; // one entry per checked out copy
    const userIds = new Set();
    const userCache = new Map(); // avoids re-reading a user that borrowed several copies
    for (const score of scores) {
        if (!score.checkedOutByUserId) {
            continue;
        }
        if (!userCache.has(score.checkedOutByUserId)) {
            userCache.set(score.checkedOutByUserId, yield User_1.User.findOne({ id: score.checkedOutByUserId }));
        }
        const user = userCache.get(score.checkedOutByUserId);
        if (!user || !user.email) {
            continue;
        }
        // Find the latest checkout for this score
        const latestCheckout = score.checkouts
            .filter((c) => !c.checkinTimestamp)
            .sort((a, b) => b.checkoutTimestamp.getTime() - a.checkoutTimestamp.getTime())[0];
        userIds.add(user.id);
        recipients.push({
            user,
            scoreId: score.id,
            checkoutDate: ((_a = latestCheckout === null || latestCheckout === void 0 ? void 0 : latestCheckout.checkoutTimestamp) === null || _a === void 0 ? void 0 : _a.toLocaleDateString("de-DE")) || "",
        });
    }
    const borrowersInfo = recipients.map((recipient) => ({
        userName: `${recipient.user.firstName} ${recipient.user.lastName}`,
        userEmail: recipient.user.email,
        scoreId: recipient.scoreId,
        checkoutDate: recipient.checkoutDate,
    }));
    return {
        scoreCount: scores.length,
        recipients,
        borrowerCount: userIds.size,
        borrowersInfo,
    };
});
/**
 * Values available as {{placeholder}} in a reminder template for one recipient.
 * A mail covers exactly one copy, so {{scoreId}} holds a single score number.
 */
const buildTemplateContext = (user, scoreId, scoreName) => ({
    firstName: user.firstName || "",
    lastName: user.lastName || "",
    scoreName: scoreName || "",
    scoreId: scoreId || "",
    // Alias for templates that were saved before the rename.
    scoreIds: scoreId || "",
});
/**
 * Preview endpoint for the reminder pages: lists the borrowers that would receive
 * an e-mail for the selected score, before the mailing is actually triggered.
 * The sample context lets the page preview the template with real data.
 */
module.exports.reminder_borrowers_get = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    try {
        const signature = (req.query.signature || "").trim();
        if (!signature) {
            return res.status(400).json({ error: "signature required" });
        }
        const { recipients, borrowerCount, borrowersInfo } = yield collectReminderBorrowers(signature);
        const testRecipient = (0, misc_utils_1.getEnvVar)("EMAIL_TEST_RECIPIENT");
        const scoreTypeMap = yield (0, score_utils_1.getScoreTypeMap)();
        const scoreName = scoreTypeMap.get(signature) || "";
        const firstRecipient = recipients[0];
        const sampleContext = firstRecipient
            ? buildTemplateContext(firstRecipient.user, firstRecipient.scoreId, scoreName)
            : null;
        return res.json({
            borrowers: borrowersInfo,
            recipientCount: recipients.length,
            borrowerCount,
            testRecipient: testRecipient || null,
            sampleContext,
        });
    }
    catch (error) {
        console.error("Error loading reminder borrowers:", error);
        return res.status(500).json({ error: "Error loading borrowers" });
    }
});
/**
 * Shared state for rendering a reminder page, so that an edited template is kept
 * when the page is re-rendered after an error.
 */
const reminderRenderState = (key, body) => __awaiter(void 0, void 0, void 0, function* () {
    var _b, _c;
    const stored = yield (0, email_template_utils_1.getReminderTemplate)(key);
    return {
        signatures: yield (0, score_utils_1.getScoreTypes)(),
        templateSubject: (_b = body === null || body === void 0 ? void 0 : body.subject) !== null && _b !== void 0 ? _b : stored.subject,
        templateHtml: (_c = body === null || body === void 0 ? void 0 : body.html) !== null && _c !== void 0 ? _c : stored.html,
        defaultSubject: email_template_utils_1.DEFAULT_REMINDER_TEMPLATES[key].subject,
        defaultHtml: email_template_utils_1.DEFAULT_REMINDER_TEMPLATES[key].html,
        placeholders: email_template_utils_1.TEMPLATE_PLACEHOLDERS,
    };
});
module.exports.early_reminder_get = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    res.render("early-reminder", Object.assign(Object.assign({}, (yield reminderRenderState("early-reminder"))), { error: undefined, success: undefined, borrowers: undefined, campaign: "", signature: "", sent: false }));
});
/**
 * Queues a reminder mailing for the selected score using the submitted template.
 * Shared by the early and the return reminder page, which only differ in texts.
 */
const handleReminderPost = (req, res, options) => __awaiter(void 0, void 0, void 0, function* () {
    var _d;
    const { signature } = req.body;
    const campaign = (req.body.campaign || "").trim();
    // The subject is edited in a textarea so that it wraps, so strip any newlines
    // that were pasted in.
    const subject = (req.body.subject || "").replace(/[\r\n]+/g, " ").trim();
    const html = (req.body.html || "").trim();
    // Keep the submitted template in the form when the page is re-rendered.
    const state = yield reminderRenderState(options.key, {
        subject,
        html: req.body.html,
    });
    const renderError = (errorKey) => res.render(options.view, Object.assign(Object.assign({}, state), { error: t(req, errorKey), success: undefined, borrowers: undefined, campaign,
        signature, sent: false }));
    if (!campaign) {
        return renderError("score.reminder.campaign.required");
    }
    if (!subject || !html) {
        return renderError("score.reminder.template.required");
    }
    try {
        const { scoreCount, recipients, borrowersInfo } = yield collectReminderBorrowers(signature);
        if (scoreCount === 0 || recipients.length === 0) {
            return renderError(options.noBorrowersKey);
        }
        // One e-mail per checked out copy, so a user with several copies is
        // reminded of each of them separately.
        const scoreTypeMap = yield (0, score_utils_1.getScoreTypeMap)();
        const scoreName = scoreTypeMap.get(signature) || ""; // composer + work
        const testRecipient = (0, misc_utils_1.getEnvVar)("EMAIL_TEST_RECIPIENT");
        let emailCount = 0;
        for (const { user, scoreId } of recipients) {
            const context = buildTemplateContext(user, scoreId, scoreName);
            yield email_queue_utils_1.emailQueueService.queueEmail({
                to: testRecipient ? testRecipient : user.email,
                subject: (0, email_template_utils_1.renderTemplate)(subject, context),
                html: (0, email_template_utils_1.renderTemplate)(html, context),
                from: process.env.SMTP_FROM,
                campaign,
            });
            emailCount++;
        }
        // The text that was actually sent becomes the default for the next mailing.
        yield (0, email_template_utils_1.saveReminderTemplate)(options.key, { subject, html }, (_d = res.locals.user) === null || _d === void 0 ? void 0 : _d.email);
        return res.render(options.view, Object.assign(Object.assign({}, state), { error: undefined, success: t(req, options.successKey, { count: emailCount }), borrowers: borrowersInfo, campaign,
            signature, sent: true }));
    }
    catch (error) {
        console.error(options.logLabel, error);
        return renderError(options.errorKey);
    }
});
module.exports.early_reminder_post = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    return handleReminderPost(req, res, {
        view: "early-reminder",
        key: "early-reminder",
        noBorrowersKey: "score.early.reminder.no.borrowers",
        successKey: "score.early.reminder.success",
        errorKey: "score.early.reminder.error",
        logLabel: "Error sending early reminders:",
    });
});
module.exports.return_reminder_get = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    res.render("return-reminder", Object.assign(Object.assign({}, (yield reminderRenderState("return-reminder"))), { error: undefined, success: undefined, borrowers: undefined, campaign: "", signature: "", sent: false }));
});
module.exports.editScoreState_post = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { scoreId } = req.body;
    try {
        const score = yield Score_1.Score.findOne({ id: scoreId });
        if (score) {
            res.status(200).json({ score });
        }
        else {
            res.status(404).json({ errors: `Score with Id ${scoreId} not found` });
        }
    }
    catch (error) {
        res.status(500).json({ error });
    }
});
module.exports.updateScoreState_post = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    const { scoreId, state } = req.body;
    try {
        let score = yield Score_1.Score.findOne({ id: scoreId });
        if (score) {
            score.state = state;
            score = yield score.save();
            res.status(200).json({ score });
        }
        else {
            res.status(404).json({ errors: `Score with Id ${scoreId} not found` });
        }
    }
    catch (error) {
        res.status(500).json({ error });
    }
});
module.exports.return_reminder_post = (req, res) => __awaiter(void 0, void 0, void 0, function* () {
    return handleReminderPost(req, res, {
        view: "return-reminder",
        key: "return-reminder",
        noBorrowersKey: "score.return.reminder.no.borrowers",
        successKey: "score.return.reminder.success",
        errorKey: "score.return.reminder.error",
        logLabel: "Error sending return reminders:",
    });
});
