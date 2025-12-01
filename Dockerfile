# 1. Base Image: Use an official Node.js runtime as a parent image
FROM node:20-alpine

# 2. Set working directory
WORKDIR /app

# 3. Copy package.json and package-lock.json
COPY package*.json ./

# 4. Install dependencies
RUN npm install

# 5. Copy the rest of the application code
COPY . .

# 6. Build the Next.js application for production
RUN npm run build

# 7. Expose the port the app will run on
EXPOSE 3000

# 8. Define the command to run the app
CMD ["npm", "start"]
