/**
 * Blog Backend Server (Node.js/Express)
 * * This file addresses all 5 tasks of the assignment:
 * 1. Project Initialization (Dependencies are assumed to be installed)
 * 2. Setup Express Server (Port 3000)
 * 3. Blog CRUD Routes (Initial implementation)
 * 4. MongoDB Integration (Mongoose setup and updating CRUD)
 * 5. Basic User Authentication (Signup/Signin with bcrypt/JWT)
 * * Dependencies required: express, cors, mongoose, bcrypt, jsonwebtoken
 * */
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

// =========================================================================
// Configuration & Initialization (Task 2 & Task 4 Setup)
// =========================================================================

const app = express();
const PORT = 3000;

// --- IMPORTANT: Update these placeholders ---
// !! CRITICAL FIX: The ENODENAME error is caused by the placeholders below.
// You MUST replace the three highlighted sections with your ACTUAL MongoDB credentials.
const MONGO_URI = 'mongodb+srv://REPLACE_WITH_YOUR_USERNAME:REPLACE_WITH_YOUR_PASSWORD@REPLACE_WITH_YOUR_CLUSTER_URL/blogdb?retryWrites=true&w=majority';
// Replace this with a strong, secret key for JWT
const JWT_SECRET = 'YOUR_SUPER_SECURE_JWT_SECRET_KEY'; 
// -------------------------------------------

// Middleware
app.use(cors());
app.use(express.json()); // To parse incoming JSON requests

// MongoDB Connection (Task 4)
mongoose.connect(MONGO_URI)
    .then(() => console.log('MongoDB connected successfully.'))
    .catch(err => console.error('MongoDB connection error:', err));


// Root Route (Task 2)
app.get('/', (req, res) => {
    res.send('Blog backend server running');
});


// =========================================================================
// Mongoose Schemas and Models (Task 4 & Task 5)
// =========================================================================

// Blog Schema (Task 4)
const BlogSchema = new mongoose.Schema({
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true }
}, { timestamps: true });

const Blog = mongoose.model('Blog', BlogSchema);

// User Schema (Task 5)
const UserSchema = new mongoose.Schema({
    username: { type: String, required: true, unique: true, trim: true },
    password: { type: String, required: true }
});

// Hash password before saving the User (Task 5 - bcrypt)
UserSchema.pre('save', async function(next) {
    if (this.isModified('password')) {
        const saltRounds = 10;
        this.password = await bcrypt.hash(this.password, saltRounds);
    }
    next();
});

const User = mongoose.model('User', UserSchema);


// =========================================================================
// Authentication Middleware (Task 5)
// =========================================================================

function authenticateToken(req, res, next) {
    // Check for the 'Authorization' header
    const authHeader = req.headers['authorization'];
    // Format: 'Bearer TOKEN'
    const token = authHeader && authHeader.split(' ')[1];

    if (token == null) {
        return res.status(401).json({ message: 'Access denied. No token provided.' });
    }

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) {
            // Token is invalid or expired
            return res.status(403).json({ message: 'Invalid or expired token.' });
        }
        // Token is valid, save user payload to request for use in routes
        req.user = user; 
        next();
    });
}


// =========================================================================
// User Authentication Routes (Task 5)
// =========================================================================

// Signup Route
app.post('/signup', async (req, res) => {
    try {
        const { username, password } = req.body;
        if (!username || !password) {
            return res.status(400).json({ message: 'Username and password are required.' });
        }
        
        const newUser = new User({ username, password });
        await newUser.save();

        res.status(201).json({ message: 'User created successfully.', userId: newUser._id });
    } catch (error) {
        if (error.code === 11000) { // MongoDB duplicate key error (for username)
            return res.status(409).json({ message: 'Username already exists.' });
        }
        console.error('Signup error:', error.message);
        res.status(500).json({ message: 'Server error during signup.' });
    }
});

// Signin Route
app.post('/signin', async (req, res) => {
    try {
        const { username, password } = req.body;
        const user = await User.findOne({ username });

        if (!user) {
            return res.status(401).json({ message: 'Authentication failed. User not found.' });
        }

        // Compare the provided password with the hashed password in the database
        const isMatch = await bcrypt.compare(password, user.password);

        if (!isMatch) {
            return res.status(401).json({ message: 'Authentication failed. Invalid credentials.' });
        }

        // Generate JWT (Task 5 - jsonwebtoken)
        // Payload includes user ID and username (don't include password)
        const token = jwt.sign(
            { id: user._id, username: user.username },
            JWT_SECRET,
            { expiresIn: '1h' } // Token expires in 1 hour
        );

        res.json({ message: 'Authentication successful', token: token });
    } catch (error) {
        console.error('Signin error:', error.message);
        res.status(500).json({ message: 'Server error during signin.' });
    }
});


// =========================================================================
// Blog CRUD Routes (Task 3 & 4)
// =========================================================================

// GET /blogs - Returns an array of blog objects (Task 3/4)
app.get('/blogs', async (req, res) => {
    try {
        const blogs = await Blog.find().sort({ createdAt: -1 }); // Get all, sorted by creation date
        res.status(200).json(blogs);
    } catch (error) {
        console.error('Error fetching blogs:', error.message);
        res.status(500).json({ message: 'Failed to retrieve blogs.' });
    }
});

// POST /blogs - Creates a new blog (Task 3/4). Restricted to authenticated users (Task 5).
app.post('/blogs', authenticateToken, async (req, res) => {
    try {
        const { title, description } = req.body;
        if (!title || !description) {
            return res.status(400).json({ message: 'Title and description are required.' });
        }

        const newBlog = new Blog({ title, description });
        const savedBlog = await newBlog.save();

        res.status(201).json(savedBlog);
    } catch (error) {
        console.error('Error creating blog:', error.message);
        res.status(500).json({ message: 'Failed to create blog.' });
    }
});

// PUT /blogs/:id - Updates an existing blog (Task 3/4). Restricted to authenticated users (Task 5).
app.put('/blogs/:id', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        const { title, description } = req.body;

        const updatedBlog = await Blog.findByIdAndUpdate(
            id,
            { title, description },
            { new: true, runValidators: true } // 'new: true' returns the updated document
        );

        if (!updatedBlog) {
            return res.status(404).json({ message: 'Blog not found.' });
        }

        res.status(200).json(updatedBlog);
    } catch (error) {
        if (error.kind === 'ObjectId') {
             return res.status(400).json({ message: 'Invalid Blog ID format.' });
        }
        console.error('Error updating blog:', error.message);
        res.status(500).json({ message: 'Failed to update blog.' });
    }
});

// DELETE /blogs/:id - Deletes a blog (Task 3/4). Restricted to authenticated users (Task 5).
app.delete('/blogs/:id', authenticateToken, async (req, res) => {
    try {
        const { id } = req.params;
        
        const deletedBlog = await Blog.findByIdAndDelete(id);

        if (!deletedBlog) {
            return res.status(404).json({ message: 'Blog not found.' });
        }
        
        res.status(200).json({ message: 'Blog deleted successfully.' });
    } catch (error) {
        if (error.kind === 'ObjectId') {
             return res.status(400).json({ message: 'Invalid Blog ID format.' });
        }
        console.error('Error deleting blog:', error.message);
        res.status(500).json({ message: 'Failed to delete blog.' });
    }
});


// =========================================================================
// Server Start (Task 2)
// =========================================================================

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});
