# 1. Base Image: Use an official Node.js image.
# Using a specific version is better for stability.
FROM node:20-slim

# 2. Set Working Directory: Create a directory inside the container
# where our app code will live.
WORKDIR /app

# 3. Copy package files: Copy the package.json and package-lock.json
# to the working directory. We copy these first to leverage Docker's caching.
# If these files don't change, Docker won't re-run 'npm install'.
COPY package*.json ./

# 4. Install Dependencies: Install the project dependencies.
RUN npm install

# 5. Copy App Code: Copy the rest of your application's code
# into the working directory.
COPY . .

# 6. Build the Application: Run the build script defined in package.json
# to create a production-ready build.
RUN npm run build

# 7. Expose Port: Tell Docker that the container will listen on port 3000.
# This is the default port for Next.js.
EXPOSE 3000

# 8. Start Command: The command to run when the container starts.
# This will start the production server.
CMD ["npm", "start"]
