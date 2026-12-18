const mongoose = require("mongoose");

const { Schema } = mongoose;
const { ObjectId } = Schema.Types;

const userSchema = new Schema(
  {
    fullName: { type: String, required: true, trim: true },
    username: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true },
    role: { type: String, enum: ["teacher", "student"], required: true },
    // Parol o'zgarganda oshiriladi: eski tokenlar (boshqa qurilmalardagi kirishlar) bekor bo'ladi.
    tokenVersion: { type: Number, default: 0 },
  },
  { timestamps: true }
);

const classSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    teacher: { type: ObjectId, ref: "User", required: true, index: true },
    code: { type: String, required: true, unique: true },
    students: [{ type: ObjectId, ref: "User" }],
  },
  { timestamps: true }
);
classSchema.index({ students: 1 });

const questionSchema = new Schema(
  {
    type: { type: String, enum: ["choice", "short"], required: true },
    text: { type: String, required: true },
    points: { type: Number, default: 1 },
    options: [String], // choice
    correctOption: Number, // choice: to'g'ri variant indeksi (0 = A)
    acceptedAnswers: [String], // short: qabul qilinadigan javoblar
  },
  { _id: false }
);

const vocabularySchema = new Schema(
  {
    leftLang: { type: String, default: "" },
    rightLang: { type: String, default: "" },
    study: { type: Boolean, default: true }, // o'quvchi so'zlarni kartochkalarda yodlay oladimi
    words: [{ _id: false, left: [String], right: [String] }],
  },
  { _id: false }
);

const assignmentSchema = new Schema(
  {
    class: { type: ObjectId, ref: "Class", required: true, index: true },
    teacher: { type: ObjectId, ref: "User", required: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    dueDate: { type: Date, default: null },
    showAnswers: { type: Boolean, default: true },
    questions: { type: [questionSchema], required: true },
    vocabulary: { type: vocabularySchema, default: null },
  },
  { timestamps: true }
);

const submissionSchema = new Schema(
  {
    assignment: { type: ObjectId, ref: "Assignment", required: true },
    student: { type: ObjectId, ref: "User", required: true, index: true },
    answers: [Schema.Types.Mixed],
    results: [{ _id: false, correct: Boolean, points: Number }],
    score: { type: Number, required: true },
    maxScore: { type: Number, required: true },
  },
  { timestamps: true }
);
submissionSchema.index({ assignment: 1, student: 1 }, { unique: true });

module.exports = {
  User: mongoose.model("User", userSchema),
  Class: mongoose.model("Class", classSchema),
  Assignment: mongoose.model("Assignment", assignmentSchema),
  Submission: mongoose.model("Submission", submissionSchema),
};
