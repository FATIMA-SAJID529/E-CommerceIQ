FROM node:22-alpine

WORKDIR /app

# Cache package dependencies
COPY package*.json ./
RUN npm install

# Copy app source files
COPY . .

# Build client production bundle
RUN npm run build

# Default environment
ENV NODE_ENV=production
ENV PORT=3000

EXPOSE 3000

# Start Express + Vite production server
CMD ["npm", "start"]
